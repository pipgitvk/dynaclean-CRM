import { NextResponse } from 'next/server';
import { getDbConnection } from '@/lib/db';
import { ensureProductListPurchasePriceColumn } from '@/lib/productsListSchema';
import { jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { logProductStockEdit } from '@/lib/productStockEditHistory';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);

const FIELD_LABELS = {
    gem_price: 'GEM Price',
    gem_last_negotiation_price: 'GEM Last Negotiation Price',
    dealer_price: 'Dealer Price',
    dp_no_warranty: 'DP No Warranty',
    dp: 'DP',
    purchase_price: 'Purchase Price',
};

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

        // 2. Parse Body
        const body = await request.json();
        const { item_code, field, value } = body;

        if (!item_code || !field) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Validate field
        const allowedFields = ['gem_price', 'gem_last_negotiation_price', 'dealer_price', 'dp_no_warranty', 'dp', 'purchase_price'];
        if (!allowedFields.includes(field)) {
            return NextResponse.json({ error: 'Invalid field' }, { status: 400 });
        }

        const db = await getDbConnection();
        await ensureProductListPurchasePriceColumn(db);

        // Read current value + name for history logging
        let itemName = null;
        let oldValue = null;
        try {
            const [rows] = await db.execute(
                `SELECT item_name, ${field} AS current_value FROM products_list WHERE item_code = ? LIMIT 1`,
                [item_code]
            );
            if (rows.length > 0) {
                itemName = rows[0].item_name || null;
                oldValue = rows[0].current_value;
            }
        } catch (readErr) {
            console.warn('Failed to read current value for history:', readErr.message);
        }

        // Update the field
        await db.execute(
            `UPDATE products_list SET ${field} = ? WHERE item_code = ?`,
            [value, item_code]
        );

        // Log to edit history when the value actually changes
        try {
            const oldStr = oldValue === null || oldValue === undefined ? '-' : String(oldValue);
            if (oldStr !== String(value)) {
                await logProductStockEdit(db, {
                    productCode: item_code,
                    itemName,
                    editedBy: payload?.username || 'Unknown',
                    description: `${FIELD_LABELS[field] || field}: ${oldStr} → ${value}`,
                });
            }
        } catch (historyError) {
            console.warn('Failed to log field edit history:', historyError.message);
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to update field:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
