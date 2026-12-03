import { NextResponse } from 'next/server';
import { getDbConnection } from '@/lib/db';
import { ensureProductListPurchasePriceColumn } from '@/lib/productsListSchema';
import { jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import fs from 'fs/promises';
import path from 'path';
import heicConvert from 'heic-convert';
import { v2 as cloudinary } from 'cloudinary';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);

/**
 * Cloudinary when creds exist and either:
 * - NODE_ENV=production (real production deploy), or
 * - PRODUCT_IMAGES_USE_CLOUDINARY=true — use when you run `npm run dev` locally but DB points to production (otherwise NODE_ENV is development and paths would stay /product_images/... on your PC only).
 * Force disk: PRODUCT_IMAGES_FORCE_LOCAL=true
 */
function useCloudinaryForProductImages() {
    if (process.env.PRODUCT_IMAGES_FORCE_LOCAL === '1' || process.env.PRODUCT_IMAGES_FORCE_LOCAL === 'true') {
        return false;
    }
    const hasCreds = Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );
    if (!hasCreds) return false;
    const optIn =
        process.env.PRODUCT_IMAGES_USE_CLOUDINARY === '1' ||
        process.env.PRODUCT_IMAGES_USE_CLOUDINARY === 'true';
    if (optIn) return true;
    return process.env.NODE_ENV === 'production';
}

function safePathSegment(seg) {
    return String(seg ?? 'x').replace(/[^\w.-]+/g, '_').slice(0, 120) || 'x';
}

async function prepareProductImageBuffer(file) {
    const originalName = file.name.replace(/ /g, '_');
    const ext = path.extname(originalName).toLowerCase();
    const isHeic = ext === '.heic' || ext === '.heif';
    let buffer = Buffer.from(await file.arrayBuffer());
    let outExt = ext;
    if (isHeic) {
        buffer = Buffer.from(await heicConvert({ buffer, format: 'JPEG', quality: 0.9 }));
        outExt = '.jpg';
    }
    const baseStem = path.basename(originalName, path.extname(originalName));
    const fileName = `${Date.now()}-${baseStem}${outExt}`;
    return { buffer, fileName };
}

async function uploadBufferToCloudinary(buffer, folder) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder, resource_type: 'image' },
            (error, result) => {
                if (error) reject(error);
                else resolve(result?.secure_url || '');
            }
        );
        stream.end(buffer);
    });
}

async function saveProductImage(file, item_name, item_code) {
    const { buffer, fileName } = await prepareProductImageBuffer(file);
    const relPath = `/product_images/products/${item_name}/${item_code}/${fileName}`;

    if (useCloudinaryForProductImages()) {
        const folder = `product_images/products/${safePathSegment(item_name)}/${safePathSegment(item_code)}`;
        const url = await uploadBufferToCloudinary(buffer, folder);
        if (!url) throw new Error('Cloudinary upload returned no URL');
        return url;
    }

    const productDir = path.join(process.cwd(), 'public/product_images/products', item_name, item_code);
    await fs.mkdir(productDir, { recursive: true });
    await fs.writeFile(path.join(productDir, fileName), buffer);
    return relPath;
}

export async function POST(request) {
    try {
        // 1. Authorization Check
        const cookieStore = await cookies();
        const token = cookieStore.get('token')?.value;

        if (!token) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let role = null;
        try {
            const { payload } = await jwtVerify(token, secret);
            role = payload.role;
        } catch (err) {
            return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
        }

        if (!['SUPERADMIN', 'DIRECTOR', 'ADMIN'].includes(String(role).toUpperCase())) {
            return NextResponse.json({ error: 'Forbidden: access denied' }, { status: 403 });
        }

        // 2. Parse Form Data
        const formData = await request.formData();
        
        const item_code = formData.get('item_code');
        const item_name = formData.get('item_name');
        const product_number = formData.get('product_number');
        const min_qty = formData.get('min_qty');
        const price_per_unit = formData.get('price_per_unit');
        const purchase_price = formData.get('purchase_price');
        const gem_price = formData.get('gem_price');
        const gem_last_negotiation_price = formData.get('gem_last_negotiation_price');
        const dealer_price = formData.get('dealer_price');
        const dp_no_warranty = formData.get('dp_no_warranty');
        const dp = formData.get('dp');
        const last_negotiation_price = formData.get('last_negotiation_price');
        const gst_rate = formData.get('gst_rate');
        const hsn_sac = formData.get('hsn_sac');
        const specification = formData.get('specification');
        const imageFile = formData.get('image');

        if (!item_code) {
            return NextResponse.json({ error: 'Missing item_code' }, { status: 400 });
        }

        const db = await getDbConnection();
        await ensureProductListPurchasePriceColumn(db);

        // Handle image upload if provided
        let imagePath = null;
        if (imageFile && imageFile.size > 0) {
            // First get the current product to get the item_name
            const [currentProduct] = await db.execute('SELECT item_name FROM products_list WHERE item_code = ?', [item_code]);
            const productName = currentProduct[0]?.item_name || item_code;
            imagePath = await saveProductImage(imageFile, productName, item_code);
        }

        // Build update query dynamically
        const updates = [];
        const values = [];

        if (item_name !== null && item_name !== undefined) {
            updates.push('item_name = ?');
            values.push(item_name);
        }
        if (product_number !== null && product_number !== undefined) {
            updates.push('product_number = ?');
            values.push(product_number);
        }
        if (min_qty !== null && min_qty !== undefined) {
            updates.push('min_qty = ?');
            values.push(min_qty);
        }
        if (price_per_unit !== null && price_per_unit !== undefined) {
            updates.push('price_per_unit = ?');
            values.push(price_per_unit);
        }
        if (purchase_price !== null && purchase_price !== undefined) {
            updates.push('purchase_price = ?');
            values.push(purchase_price);
        }
        if (gem_price !== null && gem_price !== undefined) {
            updates.push('gem_price = ?');
            values.push(gem_price);
        }
        if (gem_last_negotiation_price !== null && gem_last_negotiation_price !== undefined) {
            updates.push('gem_last_negotiation_price = ?');
            values.push(gem_last_negotiation_price);
        }
        if (dealer_price !== null && dealer_price !== undefined) {
            updates.push('dealer_price = ?');
            values.push(dealer_price);
        }
        if (dp_no_warranty !== null && dp_no_warranty !== undefined) {
            updates.push('dp_no_warranty = ?');
            values.push(dp_no_warranty);
        }
        if (dp !== null && dp !== undefined) {
            updates.push('dp = ?');
            values.push(dp);
        }
        if (last_negotiation_price !== null && last_negotiation_price !== undefined) {
            updates.push('last_negotiation_price = ?');
            values.push(last_negotiation_price);
        }
        if (gst_rate !== null && gst_rate !== undefined) {
            updates.push('gst_rate = ?');
            values.push(gst_rate);
        }
        if (hsn_sac !== null && hsn_sac !== undefined) {
            updates.push('hsn_sac = ?');
            values.push(hsn_sac);
        }
        if (specification !== null && specification !== undefined) {
            updates.push('specification = ?');
            values.push(specification);
        }

        if (imagePath) {
            updates.push('product_image = ?');
            values.push(imagePath);
        }

        if (updates.length === 0) {
            return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
        }

        values.push(item_code);

        // Get old values BEFORE update for logging
        const [oldProduct] = await db.execute(
          `SELECT item_name, product_number, min_qty, price_per_unit, purchase_price,
                  gem_price, gem_last_negotiation_price, dealer_price, dp_no_warranty, dp,
                  last_negotiation_price, gst_rate, hsn_sac, specification, product_image
           FROM products_list WHERE item_code = ?`,
          [item_code]
        );
        const oldData = oldProduct[0] || {};

        const query = `UPDATE products_list SET ${updates.join(', ')} WHERE item_code = ?`;
        await db.execute(query, values);

        // Log edit history for any changed fields
        try {
          // Get username from token
          let username = "Unknown";
          try {
            const { payload } = await jwtVerify(token, secret);
            username = payload.username || "Unknown";
          } catch (e) {
            // Continue with Unknown username
          }

          const productName = item_name || oldData.item_name;
          const changes = [];
          const numChanged = (oldVal, newVal) => Number(oldVal) !== Number(newVal);
          const strChanged = (oldVal, newVal) => String(oldVal ?? '') !== String(newVal);

          // Track what actually changed
          if (item_name !== null && item_name !== undefined && strChanged(oldData.item_name, item_name)) {
            changes.push(`Name: ${oldData.item_name ?? ''} → ${item_name}`);
          }
          if (product_number !== null && product_number !== undefined && strChanged(oldData.product_number, product_number)) {
            changes.push(`Product No: ${oldData.product_number ?? ''} → ${product_number}`);
          }
          if (min_qty !== null && min_qty !== undefined && numChanged(oldData.min_qty, min_qty)) {
            changes.push(`Min Qty: ${oldData.min_qty ?? ''} → ${min_qty}`);
          }
          if (price_per_unit !== null && price_per_unit !== undefined && numChanged(oldData.price_per_unit, price_per_unit)) {
            changes.push(`Price: ${oldData.price_per_unit ?? ''} → ${price_per_unit}`);
          }
          if (purchase_price !== null && purchase_price !== undefined && numChanged(oldData.purchase_price, purchase_price)) {
            changes.push(`Purchase Price: ${oldData.purchase_price ?? ''} → ${purchase_price}`);
          }
          if (gem_price !== null && gem_price !== undefined && numChanged(oldData.gem_price, gem_price)) {
            changes.push(`GEM Price: ${oldData.gem_price ?? ''} → ${gem_price}`);
          }
          if (gem_last_negotiation_price !== null && gem_last_negotiation_price !== undefined && numChanged(oldData.gem_last_negotiation_price, gem_last_negotiation_price)) {
            changes.push(`GEM Last Neg.: ${oldData.gem_last_negotiation_price ?? ''} → ${gem_last_negotiation_price}`);
          }
          if (dealer_price !== null && dealer_price !== undefined && numChanged(oldData.dealer_price, dealer_price)) {
            changes.push(`Dealer Price: ${oldData.dealer_price ?? ''} → ${dealer_price}`);
          }
          if (dp_no_warranty !== null && dp_no_warranty !== undefined && numChanged(oldData.dp_no_warranty, dp_no_warranty)) {
            changes.push(`DP No-Warranty: ${oldData.dp_no_warranty ?? ''} → ${dp_no_warranty}`);
          }
          if (dp !== null && dp !== undefined && numChanged(oldData.dp, dp)) {
            changes.push(`DP: ${oldData.dp ?? ''} → ${dp}`);
          }
          if (last_negotiation_price !== null && last_negotiation_price !== undefined && numChanged(oldData.last_negotiation_price, last_negotiation_price)) {
            changes.push(`Last Neg. Price: ${oldData.last_negotiation_price ?? ''} → ${last_negotiation_price}`);
          }
          if (gst_rate !== null && gst_rate !== undefined && numChanged(oldData.gst_rate, gst_rate)) {
            changes.push(`GST Rate: ${oldData.gst_rate ?? ''} → ${gst_rate}`);
          }
          if (hsn_sac !== null && hsn_sac !== undefined && strChanged(oldData.hsn_sac, hsn_sac)) {
            changes.push(`HSN: ${oldData.hsn_sac ?? ''} → ${hsn_sac}`);
          }
          if (specification !== null && specification !== undefined && strChanged(oldData.specification, specification)) {
            changes.push(`Specification: changed`);
          }
          if (imagePath && String(oldData.product_image ?? '') !== String(imagePath)) {
            changes.push(`Image: changed`);
          }

          // Only log if there are actual changes
          if (changes.length > 0) {
            const changeDesc = changes.join('; ');

            await db.execute(
              `INSERT INTO product_stock_edit_history 
                (product_code, item_name, edited_by, change_description, edited_at)
               VALUES (?, ?, ?, ?, NOW())`,
              [
                item_code,
                productName,
                username,
                changeDesc
              ]
            );
          }
        } catch (historyError) {
          console.warn("Failed to log edit history:", historyError.message);
          // Continue anyway - don't fail the update if history logging fails
        }

        // Handle image update separately - add to product_images table
        if (imagePath) {
            // Append new image to product_images table (don't delete existing)
            await db.execute(
                'INSERT IGNORE INTO product_images (item_code, image_path) VALUES (?, ?)',
                [item_code, imagePath]
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to update product:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
