import dayjs from "dayjs";
import {
  displayOrDash,
  labelForExpenseMode,
  labelForServiceType,
  normalizeSbiExpenseMode,
} from "@/lib/sbiExpenseDisplay";
import { isSbiTrainTravelMode } from "@/lib/sbiTravelOptions";

function DetailRow({ label, children }) {
  return (
    <p>
      <span className="font-medium">{label}:</span> {children}
    </p>
  );
}

function Money({ amount }) {
  return <>₹{Number(amount || 0).toFixed(2)}</>;
}

export default function SbiExpenseDetailsView({ expense }) {
  const mode = normalizeSbiExpenseMode(expense);
  const isTravel = mode === "travel";
  const isFood = mode === "food";
  const isHotel = mode === "hotel";
  const isOther = mode === "other";
  const travelMode = String(expense.travel_mode || expense.ConveyanceMode || "").trim();
  const showTrainClass =
    mode === "travel" && isSbiTrainTravelMode(travelMode) && expense.train_class;

  const total =
    Number(expense.TicketCost || 0) +
    Number(expense.HotelCost || 0) +
    Number(expense.MealsCost || 0) +
    Number(expense.OtherExpenses || 0);

  return (
    <div className="grid grid-cols-1 gap-6 text-sm sm:text-base sm:grid-cols-2">
      <div className="space-y-2 rounded bg-gray-50 p-4 shadow-sm">
        <DetailRow label="Approval">
          <span className="text-blue-600">
            {expense.approval_status || "Pending"}
          </span>
        </DetailRow>
        <DetailRow label="Username">{displayOrDash(expense.username)}</DetailRow>
        <DetailRow label="Approval Date">
          {expense.approval_date
            ? dayjs(expense.approval_date).format("DD-MM-YYYY")
            : "—"}
        </DetailRow>
        <DetailRow label="Date of Completion Task">
          {expense.TravelDate
            ? dayjs(expense.TravelDate).format("DD-MM-YYYY")
            : "—"}
        </DetailRow>
        <DetailRow label="Service Type">
          {labelForServiceType(expense.service_type)}
        </DetailRow>
        <DetailRow label="Expense Mode">
          {labelForExpenseMode(expense.expense_status)}
        </DetailRow>

        {isTravel ? (
          <>
            <DetailRow label="Travel From">
              {displayOrDash(expense.FromLocation)}
            </DetailRow>
            <DetailRow label="Travel To">
              {displayOrDash(expense.Tolocation)}
            </DetailRow>
            <DetailRow label="Distance (km)">
              {displayOrDash(expense.distance)}
            </DetailRow>
          </>
        ) : null}

        <DetailRow label="Description">{displayOrDash(expense.description)}</DetailRow>

        <p className="font-semibold text-green-600">
          <span className="font-medium text-gray-900">Total:</span>{" "}
          <Money amount={total} />
        </p>
      </div>

      <div className="space-y-2 rounded bg-gray-50 p-4 shadow-sm">
        <DetailRow label="Meeting Person">
          {displayOrDash(expense.person_name)}
        </DetailRow>
        <DetailRow label="Contact">
          {displayOrDash(expense.person_contact)}
        </DetailRow>
        <DetailRow label="Designation">
          {displayOrDash(expense.designation)}
        </DetailRow>

        {mode === "travel" ? (
          <>
            <DetailRow label="Travel Mode">{displayOrDash(travelMode)}</DetailRow>
            {showTrainClass ? (
              <DetailRow label="Train Class">
                {displayOrDash(expense.train_class)}
              </DetailRow>
            ) : null}
            <DetailRow label="Travel Cost">
              <Money amount={expense.TicketCost} />
            </DetailRow>
          </>
        ) : null}

        {isFood || isHotel ? (
          <>
            <DetailRow label="State">{displayOrDash(expense.state)}</DetailRow>
            <DetailRow label="Address">{displayOrDash(expense.address)}</DetailRow>
          </>
        ) : null}

        {isFood ? (
          <DetailRow label="Food Cost">
            <Money amount={expense.MealsCost} />
          </DetailRow>
        ) : null}

        {isHotel ? (
          <DetailRow label="Hotel Cost">
            <Money amount={expense.HotelCost} />
          </DetailRow>
        ) : null}

        {isOther ? (
          <DetailRow label="Other Expenses">
            <Money amount={expense.OtherExpenses} />
          </DetailRow>
        ) : null}

        <DetailRow label="Approved Amount">
          <Money amount={expense.approved_amount} />
        </DetailRow>
        <DetailRow label="Approved By">
          {displayOrDash(expense.approved_by)}
        </DetailRow>
      </div>
    </div>
  );
}