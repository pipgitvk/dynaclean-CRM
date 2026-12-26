import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";

async function ensurePageConnectColumn(connection) {
  const [cols] = await connection.execute(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'keywords'
       AND COLUMN_NAME = 'page_connect'`
  );
  if (cols.length === 0) {
    await connection.execute(
      `ALTER TABLE keywords
       ADD COLUMN page_connect TEXT NULL DEFAULT NULL`
    );
  }
}

// GET all keywords
export async function GET() {
  try {
    const connection = await getDbConnection();
    await ensurePageConnectColumn(connection);
    const [rows] = await connection.execute(
      `SELECT 
         k.id, k.keyword, k.page, k.page_connect, k.rank, k.assigned_to, k.updated_at, k.created_at,
         lf.rank AS latest_followup_rank,
         lf.page AS latest_followup_page,
         lf.followup_date AS latest_followup_date
       FROM keywords k
       LEFT JOIN keywords_followups lf ON lf.id = (
         SELECT id FROM keywords_followups
         WHERE keyword_id = k.id
         ORDER BY followup_date DESC, created_at DESC
         LIMIT 1
       )
       ORDER BY lf.followup_date IS NULL, lf.followup_date DESC, k.updated_at DESC`
    );

    // Ensure numeric fields are proper numbers, not strings
    const normalized = rows.map((row) => ({
      ...row,
      rank: row.rank != null ? Number(row.rank) : null,
      latest_followup_rank: row.latest_followup_rank != null ? Number(row.latest_followup_rank) : null,
    }));

    return NextResponse.json(normalized, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch keywords:", error);
    return NextResponse.json(
      { message: "Failed to fetch keywords.", error: error.message },
      { status: 500 }
    );
  }
}

// POST - Create new keyword
export async function POST(request) {
  try {
    const { keyword, page, page_connect, rank, assigned_to } = await request.json();

    if (!keyword) {
      return NextResponse.json(
        { message: "Keyword is required." },
        { status: 400 }
      );
    }

    const connection = await getDbConnection();
    await ensurePageConnectColumn(connection);

    // Check for duplicate keyword
    const [existing] = await connection.execute(
      "SELECT id FROM keywords WHERE LOWER(keyword) = LOWER(?)",
      [keyword]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { message: "This keyword already exists." },
        { status: 409 }
      );
    }

    const resolvedPageConnect =
      page_connect != null && String(page_connect).trim() !== ""
        ? String(page_connect).trim()
        : null;

    const [result] = await connection.execute(
      `INSERT INTO keywords (keyword, page, page_connect, rank, assigned_to, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [keyword, page || null, resolvedPageConnect, rank || 0, assigned_to || null]
    );

    return NextResponse.json(
      {
        message: "Keyword added successfully.",
        id: result.insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create keyword:", error);
    return NextResponse.json(
      { message: "Failed to create keyword.", error: error.message },
      { status: 500 }
    );
  }
}

// PUT - Update keyword
export async function PUT(request) {
  try {
    const { id, keyword, page, page_connect, rank, assigned_to } = await request.json();

    if (!id || !keyword) {
      return NextResponse.json(
        { message: "ID and keyword are required." },
        { status: 400 }
      );
    }

    const connection = await getDbConnection();
    await ensurePageConnectColumn(connection);

    const [existing] = await connection.execute(
      "SELECT * FROM keywords WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        { message: "Keyword not found." },
        { status: 404 }
      );
    }

    const resolvedPage = page != null && String(page).trim() !== "" ? page : null;
    const resolvedPageConnect =
      page_connect === undefined
        ? existing[0].page_connect ?? null
        : page_connect != null && String(page_connect).trim() !== ""
          ? String(page_connect).trim()
          : null;
    const resolvedRank =
      rank != null && String(rank).trim() !== "" && Number.isFinite(Number(rank))
        ? Number(rank)
        : null;
    const resolvedAssigned =
      assigned_to != null && String(assigned_to).trim() !== "" ? assigned_to : null;

    await connection.execute(
      `UPDATE keywords 
       SET keyword = ?, page = ?, page_connect = ?, rank = ?, assigned_to = ?, updated_at = NOW()
       WHERE id = ?`,
      [keyword, resolvedPage, resolvedPageConnect, resolvedRank, resolvedAssigned, id]
    );

    // Also insert a followup entry so the table's "latest followup" column reflects
    // the values the user just explicitly saved via the Edit modal.
    try {
      const [prevLatest] = await connection.execute(
        `SELECT id, status FROM keywords_followups 
         WHERE keyword_id = ? 
         ORDER BY followup_date DESC, created_at DESC 
         LIMIT 1`,
        [id]
      );
      const carryStatus = prevLatest.length ? prevLatest[0].status : "pending";
      await connection.execute(
        `INSERT INTO keywords_followups 
          (keyword_id, followup_date, page, rank, status, notes, created_at, updated_at)
         VALUES (?, CURDATE(), ?, ?, ?, ?, NOW(), NOW())`,
        [
          id,
          resolvedPage,
          resolvedRank,
          carryStatus,
          "Updated via Edit Keyword",
        ]
      );
    } catch (fErr) {
      console.error("Could not insert followup after keyword edit (non-fatal):", fErr);
    }

    return NextResponse.json(
      { message: "Keyword updated successfully." },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to update keyword:", error);
    return NextResponse.json(
      { message: "Failed to update keyword.", error: error.message },
      { status: 500 }
    );
  }
}

// DELETE - Delete keyword
export async function DELETE(request) {
  try {
    const { id } = await request.json();

    if (!id) {
      return NextResponse.json(
        { message: "ID is required." },
        { status: 400 }
      );
    }

    const connection = await getDbConnection();

    const [existing] = await connection.execute(
      "SELECT * FROM keywords WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        { message: "Keyword not found." },
        { status: 404 }
      );
    }

    await connection.execute(
      "DELETE FROM keywords WHERE id = ?",
      [id]
    );

    return NextResponse.json(
      { message: "Keyword deleted successfully." },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to delete keyword:", error);
    return NextResponse.json(
      { message: "Failed to delete keyword.", error: error.message },
      { status: 500 }
    );
  }
}
