// import { NextResponse } from "next/server";
// import { v2 as cloudinary } from "cloudinary";
// import { getDbConnection } from "@/lib/db";
// import { jwtVerify } from "jose";

// // Cloudinary config
// cloudinary.config({
//   cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
//   api_key: process.env.CLOUDINARY_API_KEY,
//   api_secret: process.env.CLOUDINARY_API_SECRET,
// });

// export async function POST(req) {
//   try {
//     const token = req.cookies.get("token")?.value;
//     if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

//     const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
//     const username = payload.username;

//     const data = await req.formData();

//     // Extract fields
//     const fields = Object.fromEntries(data.entries());
//     const attachments = data.getAll("attachments");

//     const uploadedFiles = [];

//     for (const file of attachments) {
//       if (typeof file === "object") {
//         const buffer = Buffer.from(await file.arrayBuffer());
//         const upload = await new Promise((resolve, reject) => {
//           cloudinary.uploader.upload_stream(
//             { folder: "expense_attachments" },
//             (error, result) => {
//               if (error) reject(error);
//               else resolve(result.secure_url);
//             }
//           ).end(buffer);
//         });

//         uploadedFiles.push(upload);
//       }
//     }

//     const attachmentsStr = uploadedFiles.join(", ");

//     const conn = await getDbConnection();

//     await conn.execute(
//       `INSERT INTO expenses (
//         username, TravelDate, FromLocation, Tolocation, distance,
//         description, person_name, person_contact, ConveyanceMode,
//         TicketCost, HotelCost, MealsCost, OtherExpenses,
//         attachments, approval_status
//       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//       [
//         username,
//         fields.TravelDate,
//         fields.FromLocation,
//         fields.Tolocation,
//         fields.distance,
//         fields.description,
//         fields.person_name,
//         fields.person_contact,
//         fields.ConveyanceMode,
//         fields.TicketCost,
//         fields.HotelCost,
//         fields.MealsCost,
//         fields.OtherExpenses,
//         attachmentsStr,
//         "Pending",
//       ]
//     );

//         // await conn.end();

//     return NextResponse.json({ success: true });
//   } catch (err) {
//     console.error("❌ Upload error:", err);
//     return NextResponse.json({ error: "Server error" }, { status: 500 });
//   }
// }






import { NextResponse } from "next/server";
// Removed Cloudinary import
// import { v2 as cloudinary } from "cloudinary";
import { getDbConnection } from "@/lib/db";
import {
  ensureExpenseDesignationColumn,
  ensureExpenseStateColumn,
  ensureExpenseAddressColumn,
  ensureExpenseStatusColumn,
  ensureExpenseServiceIdColumn,
  ensureExpenseServiceTypeColumn,
  ensureExpenseTrainClassColumn,
  ensureExpenseTravelModeColumn,
  ensureExpenseHotelBookingColumn,
  ensureExpenseHotelEmployeeColumn,
} from "@/lib/fetchExpenseDashboardRows";
import {
  normalizeSbiHotelBooking,
} from "@/lib/sbiHotelBookingOptions";
import { isSbiTrainTravelMode } from "@/lib/sbiTravelOptions";
import {
  getSbiFoodExpenseError,
  getSbiHotelExpenseError,
} from "@/lib/sbiFoodExpenseRules";
import { jwtVerify } from "jose";
import { INDIAN_STATES } from "@/lib/indianStates";
import {
  limitExpenseRowsToServiceEngineers,
  resolveExpenseViewerRole,
} from "@/lib/expenseViewerScope";
import fs from "fs/promises"; // For asynchronous file operations
import path from "path"; // For path manipulation

const UPLOAD_DIR = path.join(process.cwd(), "public", "expense_attachments");

export async function POST(req) {
  try {
    console.log("[expense-api] POST /api/expenses - new expense submission");
    const token = req.cookies.get("token")?.value;
    if (!token) {
      console.error("[expense-api] ERROR: Unauthorized - no token");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
    const username = payload.username;
    const submitterRole = resolveExpenseViewerRole(payload);
    const restrictHotelEmployeeToServiceEngineers =
      limitExpenseRowsToServiceEngineers(submitterRole);
    console.log(`[expense-api] user=${username}`);

    const data = await req.formData();
    const fields = Object.fromEntries(data.entries());
    const attachments = data.getAll("attachments");

    const savedFilePaths = [];
    console.log(`[expense-api] UPLOAD_DIR=${UPLOAD_DIR} attachmentsCount=${attachments?.length || 0}`);

    await fs.mkdir(UPLOAD_DIR, { recursive: true });

    for (const file of attachments) {
      if (file instanceof File) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const fileName = `${Date.now()}-${file.name}`;
        const filePath = path.join(UPLOAD_DIR, fileName);

        await fs.writeFile(filePath, buffer);
        const publicPath = `/expense_attachments/${fileName}`;
        savedFilePaths.push(publicPath);
        console.log(`[expense-api] SAVED file="${file.name}" -> ${filePath} (public: ${publicPath})`);
      } else {
        console.warn("[expense-api] SKIPPED non-File attachment:", typeof file, file);
      }
    }

    const attachmentsStr = savedFilePaths.join(", ");
    console.log(`[expense-api] DB will store attachments="${attachmentsStr}"`);

    const conn = await getDbConnection();
    await ensureExpenseTravelModeColumn(conn);
    await ensureExpenseTrainClassColumn(conn);
    await ensureExpenseServiceTypeColumn(conn);
    await ensureExpenseServiceIdColumn(conn);
    await ensureExpenseStatusColumn(conn);
    await ensureExpenseDesignationColumn(conn);
    await ensureExpenseStateColumn(conn);
    await ensureExpenseAddressColumn(conn);
    await ensureExpenseHotelBookingColumn(conn);
    await ensureExpenseHotelEmployeeColumn(conn);

    const travelMode = String(fields.travel_mode || fields.ConveyanceMode || "").trim() || null;
    const expenseStatus = String(fields.expense_status || "").trim().toLowerCase() || null;
    const trainClassRaw = String(fields.train_class || "").trim();
    const trainClass = trainClassRaw || null;

    if (expenseStatus === "travel" && isSbiTrainTravelMode(travelMode) && !trainClass) {
      return NextResponse.json(
        { error: "Please select train class (Sleeper / AC)." },
        { status: 400 }
      );
    }

    const serviceType = String(fields.service_type || "").trim() || null;
    const serviceId = String(fields.service_id || "").trim() || null;
    if (expenseStatus && !serviceType) {
      return NextResponse.json(
        { error: "Please select service type (Installation or Complaint)." },
        { status: 400 },
      );
    }
    const expenseState = String(fields.state || "").trim() || null;
    const expenseAddress = String(fields.address || "").trim() || null;
    if (expenseStatus === "food" || expenseStatus === "hotel") {
      if (!expenseState) {
        return NextResponse.json({ error: "Please select state." }, { status: 400 });
      }
      if (!expenseAddress) {
        return NextResponse.json({ error: "Please enter area." }, { status: 400 });
      }
    }
    if (expenseState && !INDIAN_STATES.includes(expenseState)) {
      return NextResponse.json({ error: "Invalid state selected." }, { status: 400 });
    }

    if (expenseStatus === "food") {
      const travelDate = fields.TravelDate;
      const [foodRows] = await conn.execute(
        `SELECT COALESCE(SUM(MealsCost), 0) AS total
         FROM expenses
         WHERE username = ?
           AND LOWER(COALESCE(expense_status, '')) = 'food'
           AND TravelDate = ?
           AND COALESCE(approval_status, '') NOT IN ('Rejected')`,
        [username, travelDate]
      );
      const existingFoodTotal = Number(foodRows?.[0]?.total || 0);
      const foodError = getSbiFoodExpenseError({
        mealsCost: fields.MealsCost,
        existingTotalForDay: existingFoodTotal,
      });
      if (foodError) {
        return NextResponse.json({ error: foodError }, { status: 400 });
      }
    }

    if (expenseStatus === "hotel") {
      const hotelBooking = normalizeSbiHotelBooking(fields.hotel_booking);
      if (!hotelBooking || !["by_employee", "by_company"].includes(hotelBooking)) {
        return NextResponse.json(
          {
            error:
              "Please select room booking (room booked by employee or room booked by company).",
          },
          { status: 400 },
        );
      }
      const hotelEmployee = String(fields.hotel_employee || "").trim();
      if (!hotelEmployee) {
        return NextResponse.json(
          { error: "Please select an employee." },
          { status: 400 },
        );
      }
      const empSql = restrictHotelEmployeeToServiceEngineers
        ? `SELECT 1 FROM rep_list
           WHERE TRIM(username) = ?
             AND COALESCE(status, 1) = 1
             AND UPPER(TRIM(COALESCE(userRole, ''))) = 'SERVICE ENGINEER'
           LIMIT 1`
        : `SELECT 1 FROM rep_list
           WHERE TRIM(username) = ?
             AND COALESCE(status, 1) = 1
           LIMIT 1`;
      const [empRows] = await conn.execute(empSql, [hotelEmployee]);
      if (!empRows?.length) {
        return NextResponse.json(
          {
            error: restrictHotelEmployeeToServiceEngineers
              ? "Selected employee must be an active service engineer."
              : "Selected employee is not active.",
          },
          { status: 400 },
        );
      }

      const travelDate = fields.TravelDate;
      const [hotelRows] = await conn.execute(
        `SELECT COALESCE(SUM(HotelCost), 0) AS total
         FROM expenses
         WHERE username = ?
           AND LOWER(COALESCE(expense_status, '')) = 'hotel'
           AND TravelDate = ?
           AND COALESCE(approval_status, '') NOT IN ('Rejected')`,
        [username, travelDate]
      );
      const existingHotelTotal = Number(hotelRows?.[0]?.total || 0);
      const hotelError = getSbiHotelExpenseError({
        hotelCost: fields.HotelCost,
        existingTotalForDay: existingHotelTotal,
      });
      if (hotelError) {
        return NextResponse.json({ error: hotelError }, { status: 400 });
      }

      fields.hotel_booking = hotelBooking;
      fields.hotel_employee = hotelEmployee;
    }

    const hotelBookingSave =
      expenseStatus === "hotel"
        ? normalizeSbiHotelBooking(fields.hotel_booking)
        : null;
    const hotelEmployeeSave =
      expenseStatus === "hotel"
        ? String(fields.hotel_employee || "").trim() || null
        : null;

    await conn.execute(
      `INSERT INTO expenses (
        username, TravelDate, FromLocation, Tolocation, distance,
        description, person_name, person_contact, designation, state, address, ConveyanceMode, travel_mode,
        train_class, expense_status, service_type, service_id,
        hotel_booking, hotel_employee,
        TicketCost, HotelCost, MealsCost, OtherExpenses,
        attachments, approval_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        username,
        fields.TravelDate,
        fields.FromLocation,
        fields.Tolocation,
        fields.distance,
        fields.description,
        fields.person_name,
        fields.person_contact,
        fields.designation || null,
        expenseState,
        expenseAddress,
        travelMode,
        travelMode,
        isSbiTrainTravelMode(travelMode) ? trainClass : null,
        expenseStatus,
        serviceType,
        serviceId,
        hotelBookingSave,
        hotelEmployeeSave,
        fields.TicketCost,
        fields.HotelCost,
        fields.MealsCost,
        fields.OtherExpenses,
        attachmentsStr,
        "Pending",
      ]
    );

        // await conn.end();

    console.log("[expense-api] SUCCESS expense created");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[expense-api] ERROR:", err?.message || err);
    console.error("[expense-api] ERROR stack:", err?.stack);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}