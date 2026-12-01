import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast"; // Import toast
import dayjs from "dayjs";
import { useRouter } from "next/navigation";
import { Link as LinkIcon } from "lucide-react";
import FallbackLink from "@/components/attachments/FallbackLink";
import {
  normalizeAttachmentPathParam,
  splitAttachmentList,
} from "@/lib/attachmentPathUtils";

const Modal = ({
  isOpen,
  closeModal,
  row,
  role,
  onPaymentSuccess,
  uiVariant = "default",
  onOpenLinkPayment,
  expenseSettled = false,
}) => {
  const isSbiUi = uiVariant === "sbi";
  const [notes, setNotes] = useState("");
  const [expenseDetails, setExpenseDetails] = useState(null);
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (row && isOpen) {
      // Fetch expense details based on row ID
      const fetchExpenseDetails = async () => {
        const response = await fetch(`/api/get-expense-details/${row.ID}`);
        const data = await response.json();
        setExpenseDetails(data[0]);
      };

      fetchExpenseDetails();
    }
  }, [isOpen, row]);

  const handleSubmit = async () => {
    if (!notes) {
      toast.error("Please add notes"); // Replacing alert with toast error
      return;
    }

    // Update the expense record in the database with payment details
    const response = await fetch("/api/update-expense-payment", {
      method: "POST",
      body: JSON.stringify({
        expenseId: row.ID,
        paymentDate: dayjs().format("YYYY-MM-DD"),
        paymentRef: "Payment done",
        notes,
      }),
    });

    if (response.ok) {
      toast.success("Payment updated successfully!"); // Success toast
      onPaymentSuccess();
      router.refresh();
      closeModal();
    } else {
      toast.error("Failed to update payment details"); // Error toast
    }
  };

  useEffect(() => {
    if (expenseDetails) {
      setNotes(expenseDetails.Notes || "");
    }
  }, [expenseDetails]);

  // Check if payment_date is already set
  const rawPaymentDate = expenseDetails?.payment_date;

  // console.log("Raw payment_date:", rawPaymentDate);

  // Convert to string if it's a Date object
  const paymentDateStr = rawPaymentDate ? String(rawPaymentDate).trim() : "";

  const invalidValues = [
    "",
    "0000-00-00",
    "0000-00-00 00:00:00",
    "1899-11-29T18:38:50.000Z", // add any other placeholder if needed
  ];

  const isPaymentDone =
    paymentDateStr &&
    !invalidValues.includes(paymentDateStr) &&
    dayjs(paymentDateStr).isValid();

  if (!isOpen || !expenseDetails || !mounted) return null;

  const attachmentPaths = splitAttachmentList(expenseDetails.attachments);

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="relative z-10 w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-semibold">Payment Details</h2>
        <div className="space-y-4 mt-4">
          <div>
            <strong>Username:</strong> {expenseDetails.username}
          </div>
          <div>
            <strong>Person Name:</strong> {expenseDetails.person_name}
          </div>
          <div>
            <strong>Approved Amount:</strong> ₹{expenseDetails.approved_amount}
          </div>
          <div>
            <strong>Approval Status:</strong> {expenseDetails.approval_status}
          </div>
          <div>
            <strong>Attachments:</strong>{" "}
            {attachmentPaths.length === 0 ? (
              <span className="text-gray-500">—</span>
            ) : (
              <ul className="list-disc ml-4 mt-1 text-blue-600 text-sm">
                {attachmentPaths.map(
                  (raw, i) => {
                    const pathOnly = normalizeAttachmentPathParam(raw);
                    const fileName =
                      pathOnly.split("/").pop() || "attachment";
                    return (
                      <li key={i}>
                        <FallbackLink pathOnly={pathOnly} fileName={fileName} />
                      </li>
                    );
                  },
                )}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium">
              Notes
            </label>
            <textarea
              id="notes"
              className="mt-1 p-2 w-full border rounded-md"
              rows="3"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isPaymentDone}
            />
          </div>

          <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              className="px-4 py-2 bg-gray-300 rounded-lg"
              onClick={closeModal}
            >
              Cancel
            </button>
            {isSbiUi && onOpenLinkPayment ? (
              <button
                type="button"
                onClick={onOpenLinkPayment}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                <LinkIcon size={16} strokeWidth={2.35} aria-hidden />
                {expenseSettled ? "Edit payment link" : "Payment link"}
              </button>
            ) : null}
            <button
              type="button"
              className={`px-4 py-2 ${
                isPaymentDone ? "bg-gray-400" : "bg-green-600"
              } text-white rounded-lg`}
              onClick={isPaymentDone ? undefined : handleSubmit}
              disabled={isPaymentDone}
            >
              {isPaymentDone ? "Payment Already Done" : "Pay Now"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
