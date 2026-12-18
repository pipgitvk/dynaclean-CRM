const INCENTIVE_PAGE_STYLE = {
  fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
  fontWeight: 700,
};

/** Plus Jakarta + bold text on main content only — not sidebar/navbar. */
export default function SalesIncentiveLayout({ children }) {
  return (
    <div
      className="font-plus-jakarta sales-incentive-page min-h-full w-full"
      style={INCENTIVE_PAGE_STYLE}
    >
      {children}
    </div>
  );
}