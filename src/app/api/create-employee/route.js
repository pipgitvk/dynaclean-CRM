import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { ensureRepListMachineCodeColumn } from "@/lib/ensureRepListMachineCode";
import { formatMachineEmployeeCodesForStorage } from "@/lib/machineEmployeeCodes";
import { resolveAllowedEmployeeRole } from "@/lib/crmEmployeeRoles";

export async function POST(request) {
  try {
    const {
      username,
      email,
      gender,
      dob,
      password,
      number,
      userRole,
      employeeType,
      machineCode,
    } = await request.json();

    // Basic validation
    if (!username || !email || !password ) {
      return NextResponse.json({ error: "Required fields are missing." }, { status: 400 });
    }

    const roleStr = await resolveAllowedEmployeeRole(userRole);
    if (!roleStr) {
      return NextResponse.json({ error: "Invalid user role." }, { status: 400 });
    }

    // Validate employee type
    const empTypeStr = String(employeeType ?? "").trim();
    if (!empTypeStr || empTypeStr === "Select Type") {
      return NextResponse.json({ error: "Please select a valid employee type." }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureRepListMachineCodeColumn(conn);
    const machineCodeStr = formatMachineEmployeeCodesForStorage(machineCode);
    const query = `
      INSERT INTO rep_list (username, email, gender, dob, password, number, userRole, employeeType, machine_code, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const values = [
      username,
      email,
      gender,
      dob,
      password,
      number,
      roleStr,
      empTypeStr,
      machineCodeStr,
      1,
    ];
    
    const [result] = await conn.execute(query, values);
        // await conn.end();

    if (result.affectedRows === 0) {
      return NextResponse.json({ error: "Failed to insert employee." }, { status: 500 });
    }

    return NextResponse.json({ message: "Employee created successfully.", empId: result.insertId }, { status: 201 });
  } catch (error) {
    console.error("Employee creation error:", error);
    console.error("Error details:", error.message);
    return NextResponse.json({ error: "Failed to create employee." }, { status: 500 });
  }
}