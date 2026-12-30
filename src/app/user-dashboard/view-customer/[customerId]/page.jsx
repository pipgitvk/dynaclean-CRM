// app/user-dashboard/view-customer/[customerId]/page.tsx
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureCustomersFollowupNotesText } from "@/lib/ensureCustomersFollowupNotesText";
import dayjs from "dayjs";
import FollowUpHistory from "@/components/Leads/FollowUpHistory";
import CustomerContactsModal from "@/components/Customers/CustomerContactsModal";
import CustomerContactHierarchyList from "@/components/Customers/CustomerContactHierarchyList";
import ViewCustomerQuotationsLink from "@/components/Customers/ViewCustomerQuotationsLink";
import CustomerWhatsAppLink from "@/components/Customers/CustomerWhatsAppLink";
import CustomerPerformaInvoiceButton from "@/components/invoice/CustomerPerformaInvoiceButton";
import ScheduleVisitModal from "@/components/scheduleVisit/ScheduleVisitModal";
import { canShowScheduleVisitOnCustomerProfile } from "@/lib/scheduleVisitScope";
import { isSalesRole } from "@/lib/isSalesRole";
import { customerPartyLedgerHref } from "@/lib/customerPartyLedger";
import {
  collectHierarchyCustomerIds,
  collectFollowupCustomerIds,
  fetchCustomerFollowupHistory,
  fetchCustomerIdsSharingPhone,
  fetchCustomerTLFollowupHistory,
  mergeFollowupHistories,
} from "@/lib/customerHierarchyFollowups";
import { isGemRole } from "@/lib/isGemRole";
import { isServiceSupportRole, sqlColumnInActiveServiceSupportUsers } from "@/lib/serviceSupportTeamScope";
import {
  customerOrderMatchParams,
  sqlCustomerOrderBelongsToCustomer,
} from "@/lib/customerOrderScope";
import { userHasModuleKey } from "@/lib/userModuleAccessServer";
import { fetchCustomerTagHistory } from "@/lib/customerTagHistory";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import Link from "next/link";
import axios from "axios";
import { notFound } from "next/navigation";

function CustomerTagsDisplay({ tags, multiTag }) {
  const segment = String(tags || "").trim();
  const multi = String(multiTag || "").trim();
  if (!segment && !multi) {
    return <span className="text-gray-400">—</span>;
  }
  return (
    <div className="flex flex-col gap-2">
      {segment ? (
        <span className="inline-block text-sm px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 break-words max-w-full">
          {segment}
        </span>
      ) : null}
      {multi ? (
        <span className="inline-block text-sm px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-800 break-words max-w-full">
          {multi}
        </span>
      ) : null}
    </div>
  );
}

export default async function CustomerPage({ params }) {
  const { customerId } = await params;
  const conn = await getDbConnection();
  await ensureCustomersFollowupNotesText(conn);

  // Fetch current user info
  const payload = await getSessionPayload();
  const userRole = payload?.role || "";
  const username = payload?.username || "";
  const isRestrictedRole = userRole === "SERVICE SUPPORT" || isGemRole(userRole);
  const hideServiceLeadSource = isSalesRole(userRole);
  const hideLeadSource = userRole === "SERVICE SUPPORT";
  const showScheduleVisitBtn = canShowScheduleVisitOnCustomerProfile(userRole);

  // Explicitly select all columns including service_lead_source
  const [custs] = await conn.execute(
    `SELECT c.customer_id, c.first_name, c.last_name, c.email, c.phone, c.company, c.address, c.gstin, c.tags, c.status, c.stage, c.lead_source, c.assigned_to, c.service_lead_source, c.lead_campaign, c.date_created, c.notes, c.parent_customer_id, c.products_interest,
      (
        SELECT cf.multi_tag
        FROM customers_followup cf
        WHERE cf.customer_id = c.customer_id
        ORDER BY cf.time_stamp DESC
        LIMIT 1
      ) AS latest_multi_tag,
      p.customer_id AS parent_id,
      CONCAT(TRIM(p.first_name), ' ', TRIM(COALESCE(p.last_name, ''))) AS parent_name,
      p.phone AS parent_phone,
      p.company AS parent_company
     FROM customers c
     LEFT JOIN customers p ON c.parent_customer_id = p.customer_id
     WHERE c.customer_id = ?`,
    [customerId],
  );
  const customer = custs[0] || {};
  // Log to verify we're getting service_lead_source
  console.log("View customer page - customer data:", customer);
  if (!customer) {
    notFound();
  }

  const customerDisplayName = [customer.first_name, customer.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  // Fetch orders count for this customer
  // SUPERADMIN/DIRECTOR: see all orders for customer
  // Assigned user (assigned_to) or lead_source = username: also see all orders for customer
  // Others: only their own orders (created_by = username)
  const isPrivilegedRole = ["SUPERADMIN", "DIRECTOR"].includes(String(userRole).toUpperCase());
  const isAssignedOrLeadSourceOwner =
    customer.assigned_to === username || customer.lead_source === username;
  const isServiceSupport = isServiceSupportRole(userRole);
  const canSeeAllOrders =
    isPrivilegedRole || isAssignedOrLeadSourceOwner || isServiceSupport;
  const orderMatch = sqlCustomerOrderBelongsToCustomer("no", "qr");
  const orderCountFrom = `FROM neworder no LEFT JOIN quotations_records qr ON no.quote_number = qr.quote_number`;
  const orderCountQuery = isServiceSupport
    ? `SELECT COUNT(DISTINCT no.order_id) AS orderCount ${orderCountFrom}
       WHERE ${orderMatch} AND ${sqlColumnInActiveServiceSupportUsers("no.created_by")}`
    : canSeeAllOrders
      ? `SELECT COUNT(DISTINCT no.order_id) AS orderCount ${orderCountFrom} WHERE ${orderMatch}`
      : `SELECT COUNT(DISTINCT no.order_id) AS orderCount ${orderCountFrom}
         WHERE ${orderMatch} AND no.created_by = ?`;
  const orderCountParams = isServiceSupport
    ? customerOrderMatchParams(customerId)
    : canSeeAllOrders
      ? customerOrderMatchParams(customerId)
      : [...customerOrderMatchParams(customerId), username];
  const [[{ orderCount }]] = await conn.execute(orderCountQuery, orderCountParams);

  let latestQuoteNumber = "";
  try {
    const [quoteRows] = await conn.execute(
      `SELECT quote_number
       FROM quotations_records
       WHERE customer_id = ?
       ORDER BY quote_date DESC, quote_number DESC
       LIMIT 1`,
      [customerId],
    );
    latestQuoteNumber = quoteRows[0]?.quote_number
      ? String(quoteRows[0].quote_number).trim()
      : "";
  } catch {
    latestQuoteNumber = "";
  }
  const canCreatePerformaInvoice = await userHasModuleKey(
    username,
    userRole,
    "performa-invoices",
  );

  let cust_analysis_external = {};
  const phone = customer.phone != null ? String(customer.phone).trim() : "";
  if (phone) {
    const token = "MsvlRZ16sFnrtGcfuZ2Fjk3CIA4Zsm90jPUZFkVqDsI";
    try {
      const result = await axios.get(
        `https://srvr2.dynacleanindustries.com/api/customer-analysis/external/${encodeURIComponent(phone)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        },
      );
      cust_analysis_external = result.data ?? {};
    } catch {
      // Optional external service — page must still render for sales/ops if API is down or returns an error
    }
  }

  // Fetch child contacts (members under this customer)
  const [childContacts] = await conn.execute(
    `SELECT customer_id, first_name, last_name, phone 
     FROM customers 
     WHERE parent_customer_id = ?
     ORDER BY first_name ASC`,
    [customerId],
  );
  console.log(`[View Customer] Fetched ${childContacts?.length || 0} child contacts for customer ${customerId}:`, childContacts);

  // Also fetch parent and siblings if this customer has a parent
  let parentContact = null;
  let siblingContacts = [];
  const [selfRows] = await conn.execute(
    `SELECT customer_id, first_name, last_name, phone, parent_customer_id
     FROM customers
     WHERE customer_id = ?`,
    [customerId],
  );
  const selfData = selfRows?.[0];
  if (selfData?.parent_customer_id) {
    const [parentRows] = await conn.execute(
      `SELECT customer_id, first_name, last_name, phone
       FROM customers
       WHERE customer_id = ?`,
      [selfData.parent_customer_id],
    );
    parentContact = parentRows?.[0];
    
    // Fetch siblings (other children of the same parent)
    const [siblingRows] = await conn.execute(
      `SELECT customer_id, first_name, last_name, phone
       FROM customers
       WHERE parent_customer_id = ? AND customer_id != ?
       ORDER BY first_name ASC`,
      [selfData.parent_customer_id, customerId],
    );
    siblingContacts = siblingRows || [];
    console.log(`[View Customer] Customer ${customerId} has parent ${selfData.parent_customer_id}, ${siblingContacts.length} siblings`);
  }

  const hierarchyCustomerIds = collectHierarchyCustomerIds({
    customerId,
    parentContact,
    siblingContacts,
    childContacts,
  });
  const followupCustomerIds = await collectFollowupCustomerIds(conn, {
    customerId,
    phone: customer.phone,
    parentContact,
    siblingContacts,
    childContacts,
  });
  const samePhoneCustomerIds = await fetchCustomerIdsSharingPhone(conn, customer.phone);
  const followupMergedByPhone = samePhoneCustomerIds.length > 1;
  const showFollowupContactColumn =
    hierarchyCustomerIds.length > 1 || followupMergedByPhone;
  const employeeFups = await fetchCustomerFollowupHistory(conn, {
    customerIds: followupCustomerIds,
    phone: customer.phone,
    includeContactLabel: showFollowupContactColumn,
    userRole,
    username,
  });
  const tlFups = await fetchCustomerTLFollowupHistory(conn, {
    customerIds: followupCustomerIds,
    includeContactLabel: showFollowupContactColumn,
  });
  const fups = mergeFollowupHistories(employeeFups, tlFups);
  const savedTagHistory = await fetchCustomerTagHistory(conn, customerId);

  let tagHistory = savedTagHistory;
  if (tagHistory.length === 0) {
    // Fallback: derive historical tag changes from existing follow-up rows
    const chrono = [...fups]
      .filter((r) => String(r.multi_tag || "").trim())
      .reverse();
    let prev = "";
    const derived = [];
    for (const r of chrono) {
      const curr = String(r.multi_tag || "").trim();
      if (curr.toLowerCase() !== prev.toLowerCase()) {
        derived.push({
          id: `f-${r.time_stamp || r.followed_date}-${derived.length}`,
          tag: curr,
          previous_tag: prev || null,
          changed_by: r.followed_by || null,
          source: r.followup_source === "TL" ? "tl_followup" : "followup",
          created_at: r.time_stamp || r.followed_date || null,
        });
        prev = curr;
      }
    }
    tagHistory = derived.reverse();
  }

  const formatTagSource = (src) => {
    const s = String(src || "").toLowerCase();
    if (s === "edit_customer") return "Edit Customer";
    if (s === "service_followup") return "Service Follow-up";
    if (s === "gem_followup") return "GEM Follow-up";
    if (s === "tl_followup") return "TL Follow-up";
    return "Follow-up";
  };

  // await conn.end();

  return (
    <div className="mx-auto text-gray-700 px-4 py-8">
      <h1 className="text-2xl font-semibold mb-6">
        {customer.first_name || "Unnamed"} (ID: {customer.customer_id})
      </h1>

      <div className="grid grid-cols-1 gap-8 mb-8">
        {/* Customer Details Block */}
        <div className="bg-white shadow-md rounded-xl p-6 border border-gray-100">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 border-b pb-3">
            Customer Details
          </h2>
    <div className="w-full flex flex-col lg:flex-row gap-10">

  {/* LEFT SIDE – Customer Details */}
  <div className="w-full lg:w-[60%]">
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-6">

      {/* Row 1 */}
      <div>
        <dt className="text-sm font-medium text-gray-500">Email</dt>
        <dd className="mt-1 text-gray-800 break-words">
          {customer.email || "-"}
        </dd>
      </div>

      <div>
        <dt className="text-sm font-medium text-gray-500">Phone</dt>
        <dd className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-blue-600 font-medium">
            {customer.phone || "-"}
          </span>
          {customer.phone ? (
            <CustomerWhatsAppLink phone={customer.phone} />
          ) : null}
        </dd>
      </div>

      {/* Row 2 */}
      <div>
        <dt className="text-sm font-medium text-gray-500">
          Product Interested
        </dt>
        <dd className="mt-1 text-gray-800 font-semibold">
          {customer.products_interest || "-"}
        </dd>
      </div>

      <div>
        <dt className="text-sm font-medium text-gray-500">Company</dt>
        <dd className="mt-1 text-gray-800">
          {customer.company || "-"}
        </dd>
      </div>

      {/* Row 3 */}
      <div className="sm:col-span-2">
        <dt className="text-sm font-medium text-gray-500">Tags</dt>
        <dd className="mt-1">
          <CustomerTagsDisplay
            tags={customer.tags}
            multiTag={customer.latest_multi_tag}
          />
        </dd>
      </div>

      <div>
        <dt className="text-sm font-medium text-gray-500">Status</dt>
        <dd className="mt-1 text-gray-800">
          {customer.status || "-"}
        </dd>
      </div>

      {/* Row 4 */}
      {!hideLeadSource && (
        <div>
          <dt className="text-sm font-medium text-gray-500">Lead Source</dt>
          <dd className="mt-1 text-gray-800">
            {customer.lead_source || "-"}
          </dd>
        </div>
      )}

      {!hideServiceLeadSource && (
        <div>
          <dt className="text-sm font-medium text-gray-500">Service Lead Source</dt>
          <dd className="mt-1 text-gray-800">
            {customer.service_lead_source || "-"}
          </dd>
        </div>
      )}

      <div>
        <dt className="text-sm font-medium text-gray-500">
          Lead Campaign
        </dt>
        <dd className="mt-1 text-gray-800">
          {customer.lead_campaign || "-"}
        </dd>
      </div>

      {/* Row 5 - Parent (for Add Contact / member customers) */}
      {customer.parent_id && (
        <>
          <div>
            <dt className="text-sm font-medium text-gray-500">Parent Customer</dt>
            <dd className="mt-1 text-gray-800">
              <Link
                href={`/user-dashboard/view-customer/${customer.parent_id}`}
                className="text-blue-600 hover:text-blue-800 font-medium underline"
              >
                {customer.parent_name?.trim() || "—"} (ID: {customer.parent_id})
              </Link>
            </dd>
          </div>
          {customer.parent_phone && (
            <div>
              <dt className="text-sm font-medium text-gray-500">Parent Phone</dt>
              <dd className="mt-1 text-gray-800">{customer.parent_phone}</dd>
            </div>
          )}
        </>
      )}

      <div>
        <dt className="text-sm font-medium text-gray-500">Address</dt>
        <dd className="mt-1 text-gray-800 break-words">
          {customer.address || "-"}
        </dd>
      </div>

      <div>
        <dt className="text-sm font-medium text-gray-500">GSTIN</dt>
        <dd className="mt-1 text-gray-800 break-words">
          {customer.gstin?.trim() ? customer.gstin : "-"}
        </dd>
      </div>

      <div>
        <dt className="text-sm font-medium text-gray-500">Created</dt>
        <dd className="mt-1 text-gray-800">
          {customer.date_created
            ? dayjs(customer.date_created).format("DD-MM-YYYY")
            : "-"}
        </dd>
      </div>

      {/* Full-width Notes */}
      <div className="sm:col-span-2">
        <dt className="text-sm font-medium text-gray-500">Notes</dt>
        <dd className="mt-1 text-gray-800 break-words">
          {customer.notes || "-"}
        </dd>
      </div>

    </dl>
  </div>

  {/* RIGHT SIDE – Suggestion Summary */}
  <div className="w-full lg:w-[40%]">
    <div className=" p-2 rounded-xl  h-fit">
      
      <h3 className="text-lg font-semibold text-gray-800 mb-3">
       Suggestion Summary
      </h3>

      <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
        {cust_analysis_external?.next_suggestion_summary || "No summary available."}
      </p>

    </div>

     <div className=" p-2 rounded-xl  h-fit">
      
      <h3 className="text-lg font-semibold text-gray-800 mb-3">
       Suggestion Transcription
      </h3>

      <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
        {cust_analysis_external?.next_suggestion_transcription || "No transcription available."}
      </p>

    </div>

    {/* Contact Hierarchy Section */}
    <div className="flex max-h-[min(32rem,70vh)] min-h-0 flex-col rounded-xl p-2">
      <h3 className="mb-3 shrink-0 text-lg font-semibold text-gray-800">
        Contact Hierarchy
      </h3>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pr-1">
        <CustomerContactHierarchyList
          layout="sidebar"
          parentContact={parentContact}
          siblingContacts={siblingContacts}
          childContacts={childContacts}
          currentCustomer={{
            customer_id: customer.customer_id,
            first_name: customer.first_name,
            last_name: customer.last_name,
            phone: customer.phone,
          }}
          dashboardBase="user-dashboard"
          userRole={userRole}
        />
      </div>
    </div>
  </div>
  

</div>


         
        </div>

        {/* Actions and Follow-up History Block */}
        <div className="bg-white shadow-lg rounded-lg p-6 flex flex-col">
          <h2 className="text-2xl font-bold text-gray-800 mb-5">Actions</h2>
          <div className="flex flex-col gap-3 mb-10 w-full md:flex-row md:flex-wrap md:items-stretch md:gap-3">
            {/* Follow-up button - visible to all */}
            <a
              href={`/user-dashboard/view-customer/${customerId}/follow-up`}
              className="btn text-white bg-green-600 hover:bg-green-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
            >
              Follow-up
            </a>

            {/* Edit button - visible to all */}
            <a
              href={`/user-dashboard/view-customer/${customerId}/edit`}
              className="btn text-white bg-yellow-600 hover:bg-yellow-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
            >
              Edit
            </a>

            {/* Demo Registration - hidden for all EXCEPT specific roles */}
            {/* Only show for non-restricted roles */}
            {!isRestrictedRole && (
              <a
                href={`/user-dashboard/view-customer/${customerId}/demo`}
                className="btn text-white bg-blue-600 hover:bg-blue-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
              >
                Demo Registration
              </a>
            )}

            {/* View Contacts - visible to all */}
            <CustomerContactsModal
              customerId={customerId}
              userRole={userRole}
            />

            {/* View All Quotations - visible to all */}
            <ViewCustomerQuotationsLink
              customerId={customerId}
              dashboardBase="user-dashboard"
              variant="user"
            />

            {/* Add Quotation - visible to all */}
            <Link
              href={`/user-dashboard/quotations/new?customerId=${customerId}`}
              className="btn text-white bg-amber-900 hover:bg-amber-950 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
            >
              add Quotation
            </Link>

            {canCreatePerformaInvoice && (
              <CustomerPerformaInvoiceButton
                quotationNumber={latestQuoteNumber}
                href={`/user-dashboard/invoices/performa?quotation_number=${encodeURIComponent(latestQuoteNumber)}`}
                className="btn text-white bg-purple-600 hover:bg-purple-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
              />
            )}

            {/* Special Price - visible to all */}
            <Link
              href={`/user-dashboard/special-pricing/${customerId}`}
              className="btn text-white bg-pink-600 hover:bg-pink-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
            >
              Special Price
            </Link>

            {/* View Ledger - hidden for SERVICE SUPPORT */}
            {userRole !== "SERVICE SUPPORT" && (
              <Link
                href={customerPartyLedgerHref(customerId, userRole)}
                className="btn text-white bg-indigo-600 hover:bg-indigo-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
              >
                View Ledger
              </Link>
            )}

            {showScheduleVisitBtn && (
              <ScheduleVisitModal
                customerId={customerId}
                customerName={customerDisplayName}
                contact={customer.phone}
                address={customer.address}
                buttonLabel="Schedule Visit"
                prefillVisitAddress={false}
              />
            )}

            {/* Orders button - visible only if customer has orders */}
            {orderCount > 0 && (
              <Link
                href={`/user-dashboard/view-customer/${customerId}/orders`}
                className="btn text-white bg-teal-600 hover:bg-teal-700 py-2 px-4 rounded-md w-full md:w-auto text-center transition duration-300"
              >
                Orders ({orderCount})
              </Link>
            )}
          </div>

          <section className="mb-8">
            <h2 className="text-2xl font-bold mb-4">Tag History</h2>
            {tagHistory.length === 0 ? (
              <p className="text-sm text-gray-500">
                No tag history recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50 text-gray-600 uppercase text-xs tracking-wide">
                    <tr>
                      <th className="px-4 py-2.5 text-left whitespace-nowrap">
                        Date &amp; Time
                      </th>
                      <th className="px-4 py-2.5 text-left">Tag</th>
                      <th className="px-4 py-2.5 text-left">Previous Tag</th>
                      <th className="px-4 py-2.5 text-left whitespace-nowrap">
                        Updated By
                      </th>
                      <th className="px-4 py-2.5 text-left whitespace-nowrap">
                        Source
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {tagHistory.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 whitespace-nowrap text-gray-700">
                          {item.created_at
                            ? formatCrmDatetimeForISTDisplay(item.created_at)
                            : "-"}
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-1">
                            {String(item.tag || "")
                              .split(",")
                              .map((t) => t.trim())
                              .filter(Boolean)
                              .map((t, idx) => (
                                <span
                                  key={`${item.id}-t-${idx}`}
                                  className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800"
                                >
                                  {t}
                                </span>
                              ))}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-gray-600">
                          {item.previous_tag ? (
                            <div className="flex flex-wrap gap-1">
                              {String(item.previous_tag)
                                .split(",")
                                .map((t) => t.trim())
                                .filter(Boolean)
                                .map((t, idx) => (
                                  <span
                                    key={`${item.id}-p-${idx}`}
                                    className="inline-block rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                                  >
                                    {t}
                                  </span>
                                ))}
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-gray-700">
                          {item.changed_by || "-"}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-gray-600">
                          {formatTagSource(item.source)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h2 className="text-2xl font-bold mb-4">Follow-up History</h2>
            {followupMergedByPhone ? (
              <p className="mb-3 text-sm text-slate-600">
                Same phone number has multiple customer IDs (
                <span className="font-semibold tabular-nums">
                  {samePhoneCustomerIds.sort((a, b) => a - b).join(", ")}
                </span>
                ) — follow-ups are merged; <span className="font-medium">Customer ID</span>{" "}
                column shows which record each note belongs to.
              </p>
            ) : null}
            <FollowUpHistory
              entries={fups}
              cust_analysis_external={cust_analysis_external}
              userRole={userRole}
              mergedByPhone={followupMergedByPhone}
            />
          </section>
        </div>
      </div>
    </div>
  );


}
