import { getDbConnection } from "@/lib/db";
import {
  ensureExpenseAddressColumn,
  ensureExpenseDesignationColumn,
  ensureExpenseServiceTypeColumn,
  ensureExpenseStateColumn,
  ensureExpenseStatusColumn,
  ensureExpenseTrainClassColumn,
  ensureExpenseTravelModeColumn,
} from "@/lib/fetchExpenseDashboardRows";
import { isSbiTrainTravelMode } from "@/lib/sbiTravelOptions";
import { INDIAN_STATES } from "@/lib/indianStates";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";

export async function PUT(req, { params }) {
  try {
    const { expenseId } = await params;
    console.log(`[expense-edit] PUT /api/expenses/${expenseId} - update expense`);
    const formData = await req.formData();

    // Extract form fields
    const TravelDate = formData.get("TravelDate");
    const FromLocation = formData.get("FromLocation");
    const Tolocation = formData.get("Tolocation");
    const distance = formData.get("distance");
    const person_name = formData.get("person_name");
    const person_contact = formData.get("person_contact");
    const designation = formData.get("designation");
    const ConveyanceMode = formData.get("ConveyanceMode");
    const travelModeRaw = formData.get("travel_mode");
    const expenseStatusRaw = formData.get("expense_status");
    const trainClassRaw = formData.get("train_class");
    const serviceTypeRaw = formData.get("service_type");
    const stateRaw = formData.get("state");
    const addressRaw = formData.get("address");
    const TicketCost = formData.get("TicketCost");
    const HotelCost = formData.get("HotelCost");
    const MealsCost = formData.get("MealsCost");
    const OtherExpenses = formData.get("OtherExpenses");
    const description = formData.get("description");
    const existingAttachments = formData.get("existingAttachments");

    const newAttachments = [];
    const attachments = formData.getAll("attachments");
    const uploadDir = join(process.cwd(), "public", "attachments");
    console.log(`[expense-edit] UPLOAD_DIR=${uploadDir} newFilesCount=${attachments?.length || 0}`);

    for (const file of attachments) {
      if (file && file.size > 0) {
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const timestamp = Date.now();
        const filename = `${timestamp}-${file.name}`;
        const filePath = join(uploadDir, filename);

        await mkdir(uploadDir, { recursive: true });
        await writeFile(filePath, buffer);
        const publicPath = `/attachments/${filename}`;
        newAttachments.push(publicPath);
        console.log(`[expense-edit] SAVED file="${file.name}" -> ${filePath} (public: ${publicPath})`);
      }
    }

    // Combine existing and new attachments
    const allAttachments = [];
    if (existingAttachments) {
      allAttachments.push(...existingAttachments.split(", ").filter(Boolean));
    }
    allAttachments.push(...newAttachments);
    const finalAttachments = allAttachments.join(", ");
    console.log(`[expense-edit] finalAttachments="${finalAttachments}"`);

    const conn = await getDbConnection();
    await ensureExpenseTravelModeColumn(conn);
    await ensureExpenseTrainClassColumn(conn);
    await ensureExpenseStatusColumn(conn);
    await ensureExpenseDesignationColumn(conn);
    await ensureExpenseServiceTypeColumn(conn);
    await ensureExpenseStateColumn(conn);
    await ensureExpenseAddressColumn(conn);

    const expenseStatus = String(expenseStatusRaw || "").trim().toLowerCase() || null;
    let travelMode =
      String(travelModeRaw || ConveyanceMode || "")
        .trim() || null;
    const trainClass = String(trainClassRaw || "").trim() || null;
    const serviceType = String(serviceTypeRaw || "").trim() || null;
    const expenseState = String(stateRaw || "").trim() || null;
    const expenseAddress = String(addressRaw || "").trim() || null;

    if (expenseStatus === "travel" && isSbiTrainTravelMode(travelMode) && !trainClass) {
      return new Response(
        JSON.stringify({ ok: false, error: "Please select train class (Sleeper / AC)." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }
    if (expenseStatus === "food" || expenseStatus === "hotel") {
      if (!expenseState) {
        return new Response(JSON.stringify({ ok: false, error: "Please select state." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (!expenseAddress) {
        return new Response(JSON.stringify({ ok: false, error: "Please enter address." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    if (expenseState && !INDIAN_STATES.includes(expenseState)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid state selected." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (expenseStatus && expenseStatus !== "travel") {
      travelMode = null;
    }

    const [expenseRows] = await conn.execute(
      "SELECT approval_status FROM expenses WHERE ID = ?",
      [expenseId],
    );

    if (!expenseRows.length) {
      return new Response(JSON.stringify({ ok: false, error: "Expense not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (expenseRows[0].approval_status === "Approved" || expenseRows[0].approval_status === "Rejected") {
      return new Response(JSON.stringify({ ok: false, error: "Approved or rejected expenses cannot be edited" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const conveyanceStored =
      expenseStatus === "travel"
        ? travelMode
        : expenseStatus
          ? "-"
          : ConveyanceMode || null;
    const travelModeStored =
      expenseStatus === "travel" ? travelMode : expenseStatus ? null : travelMode;
    const trainClassStored =
      expenseStatus === "travel" && isSbiTrainTravelMode(travelMode) ? trainClass : null;

    const sql = `UPDATE expenses SET
      TravelDate = ?,
      FromLocation = ?,
      Tolocation = ?,
      distance = ?,
      person_name = ?,
      person_contact = ?,
      designation = ?,
      state = ?,
      address = ?,
      ConveyanceMode = ?,
      travel_mode = ?,
      train_class = ?,
      expense_status = ?,
      service_type = ?,
      TicketCost = ?,
      HotelCost = ?,
      MealsCost = ?,
      OtherExpenses = ?,
      description = ?,
      attachments = ?
    WHERE ID = ?`;

    const values = [
      TravelDate || null,
      FromLocation || null,
      Tolocation || null,
      Number(distance || 0),
      person_name || null,
      person_contact || null,
      designation || null,
      expenseState,
      expenseAddress,
      conveyanceStored,
      travelModeStored,
      trainClassStored,
      expenseStatus,
      serviceType,
      Number(TicketCost || 0),
      Number(HotelCost || 0),
      Number(MealsCost || 0),
      Number(OtherExpenses || 0),
      description || null,
      finalAttachments || null,
      expenseId,
    ];

    const [result] = await conn.execute(sql, values);
    // await conn.end();

    console.log(`[expense-edit] SUCCESS expenseId=${expenseId} affectedRows=${result.affectedRows}`);
    return new Response(JSON.stringify({ ok: true, affectedRows: result.affectedRows }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(`[expense-edit] ERROR expenseId=${expenseId}:`, e?.message || e);
    console.error("[expense-edit] ERROR stack:", e?.stack);
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function PATCH(req, { params }) {
  try {
    const { expenseId } = await params;
    const { linked_statement_ids } = await req.json();

    const conn = await getDbConnection();
    
    // 1. Clear current links for this expense in statements table
    await conn.execute(
      "UPDATE statements SET client_expense_id = NULL WHERE client_expense_id = ?",
      [expenseId]
    );

    // 2. Update expenses table with new statement IDs
    const sql = `UPDATE expenses SET linked_statement_ids = ? WHERE ID = ?`;
    const [result] = await conn.execute(sql, [
      JSON.stringify(linked_statement_ids || []),
      expenseId,
    ]);

    // 3. Update statements table with new expense ID
    if (linked_statement_ids && linked_statement_ids.length > 0) {
      // Create placeholders for the IN clause (?,?,?)
      const placeholders = linked_statement_ids.map(() => "?").join(",");
      await conn.execute(
        `UPDATE statements SET client_expense_id = ? WHERE id IN (${placeholders})`,
        [expenseId, ...linked_statement_ids]
      );
    }

    return new Response(JSON.stringify({ ok: true, affectedRows: result.affectedRows }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(`[expense-link] ERROR expenseId=${expenseId}:`, e?.message || e);
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}


