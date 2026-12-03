import { NextResponse } from 'next/server';
import { getDbConnection } from '@/lib/db';
import { jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { logProductStockEdit } from '@/lib/productStockEditHistory';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);

export async function POST(request) {
    try {
        // 1. Authorization Check
        const cookieStore = await cookies();
        const token = cookieStore.get('token')?.value;

        if (!token) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let payload = null;
        try {
            ({ payload } = await jwtVerify(token, secret));
        } catch (err) {
            return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
        }

        const role = payload?.role;
        if (!['SUPERADMIN', 'DIRECTOR', 'ADMIN'].includes(String(role).toUpperCase())) {
            return NextResponse.json({ error: 'Forbidden: access denied' }, { status: 403 });
        }

        // 2. Parse request body
        const { item_code, gst_rate } = await request.json();

        if (!item_code) {
            return NextResponse.json({ error: 'Missing item_code' }, { status: 400 });
        }

        if (gst_rate === null || gst_rate === undefined || gst_rate === '') {
            return NextResponse.json({ error: 'Missing gst_rate' }, { status: 400 });
        }

        const db = await getDbConnection();

        // Read current value + name for history logging
        let itemName = null;
        let oldValue = null;
        try {
            const [rows] = await db.execute(
                'SELECT item_name, gst_rate AS current_value FROM products_list WHERE item_code = ? LIMIT 1',
                [item_code]
            );
            if (rows.length > 0) {
                itemName = rows[0].item_name || null;
                oldValue = rows[0].current_value;
            }
        } catch (readErr) {
            console.warn('Failed to read current GST for history:', readErr.message);
        }

        // Update GST rate
        const [result] = await db.execute(
            'UPDATE products_list SET gst_rate = ? WHERE item_code = ?',
            [gst_rate, item_code]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: 'Product not found' }, { status: 404 });
        }

        // Log to edit history when the value actually changes
        try {
            const oldStr = oldValue === null || oldValue === undefined ? '-' : String(oldValue);
            if (oldStr !== String(gst_rate)) {
                await logProductStockEdit(db, {
                    productCode: item_code,
                    itemName,
                    editedBy: payload?.username || 'Unknown',
                    description: `GST Rate: ${oldStr} → ${gst_rate}`,
                });
            }
        } catch (historyError) {
            console.warn('Failed to log GST edit history:', historyError.message);
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to update GST rate:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
