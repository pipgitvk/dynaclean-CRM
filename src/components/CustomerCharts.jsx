// components/CustomerCharts.jsx
"use client";
import { useState, useEffect } from "react";
import { Pie, Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";

ChartJS.register(ArcElement, Tooltip, Legend);

const ALLOWED_STATUSES = [
  "New",
  "Contacted",
  "Interested",
  "Demo Scheduled",
  "Demo Completed",
  "Qualified",
  "Quotation Sent",
  "Quotation Revised",
  "Negotiation / Follow-up",
  "Decision Pending",
  "Won (Order Received)",
  "Lost",
  "Disqualified / Invalid Lead",
  "Very Good",
  "Average",
  "Poor",
  "Denied",
];


const CAMPAIGN_DEFINITIONS = [
  { value: "india_mart", label: "India Mart", color: "#10B981" },
  { value: "social_media", label: "Social Media", color: "#EC4899" },
  { value: "google_ads", label: "Google Ads", color: "#A855F7" },
  { value: "visit", label: "Visit", color: "#F97316" },
  { value: "website_visit", label: "Website Visit", color: "#22D3EE" },
  { value: "reference", label: "Reference", color: "#3B82F6" },
];

const TAG_PALETTE = [
  "#0EA5E9",
  "#10B981",
  "#F43F5E",
  "#F59E0B",
  "#8B5CF6",
  "#14B8A6",
  "#EC4899",
  "#6366F1",
  "#94A3B8",
];

function getTagChartColor(tag, idx) {
  const k = String(tag || "").toLowerCase();
  if (k === "cancel order") return "#F43F5E";
  if (k === "received order") return "#10B981";
  if (k === "prime") return "#EAB308";
  if (k === "strong follow-up") return "#F59E0B";
  if (k === "running order") return "#F97316";
  if (k === "repeat order") return "#06B6D4";
  if (k === "other") return "#94A3B8";
  return TAG_PALETTE[idx % TAG_PALETTE.length];
}

export default function CustomerCharts({
  customers,
  statusStats,
  campaignStats,
  stageStats,
  tagStats = [],
  hideStatusChart = false,
}) {
  const [chartData, setChartData] = useState({
    status: {},
    campaign: {},
  });

  useEffect(() => {
    const hasAggregatedStats =
      (statusStats && statusStats.length > 0) ||
      (campaignStats && campaignStats.length > 0);

    if (!hasAggregatedStats && (!customers || customers.length === 0)) {
      return;
    }

    let statusCounts = {};
    let campaignCounts = {};

    // Prefer aggregated stage stats if provided, otherwise fall back to statusStats,
    // and finally derive from customers.stage
    if (stageStats && stageStats.length > 0) {
      statusCounts = stageStats.reduce((acc, row) => {
        if (!row.stage) return acc;
        if (!ALLOWED_STATUSES.includes(row.stage)) return acc;
        acc[row.stage] = (acc[row.stage] || 0) + Number(row.count || 0);
        return acc;
      }, {});
    } else if (statusStats && statusStats.length > 0) {
      statusCounts = statusStats.reduce((acc, row) => {
        if (!row.status) return acc;
        if (!ALLOWED_STATUSES.includes(row.status)) return acc;
        acc[row.status] = (acc[row.status] || 0) + Number(row.count || 0);
        return acc;
      }, {});
    }

    if (campaignStats && campaignStats.length > 0) {
      campaignCounts = campaignStats.reduce((acc, row) => {
        if (!row.campaign && !row.lead_campaign) return acc;
        const key = row.campaign || row.lead_campaign;
        const def = CAMPAIGN_DEFINITIONS.find((c) => c.value === key);
        if (!def) return acc;
        acc[key] = (acc[key] || 0) + Number(row.count || 0);
        return acc;
      }, {});
    }

    if ((!stageStats || stageStats.length === 0) && (!statusStats || statusStats.length === 0) && customers && customers.length) {
      statusCounts = customers.reduce((acc, curr) => {
        const key = curr.stage || curr.status;
        if (!key) return acc;
        if (!ALLOWED_STATUSES.includes(key)) return acc;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
    }

    if ((!campaignStats || campaignStats.length === 0) && customers && customers.length) {
      campaignCounts = customers.reduce((acc, curr) => {
        if (!curr.lead_campaign) return acc;
        const def = CAMPAIGN_DEFINITIONS.find((c) => c.value === curr.lead_campaign);
        if (!def) return acc;
        acc[curr.lead_campaign] = (acc[curr.lead_campaign] || 0) + 1;
        return acc;
      }, {});
    }

    const statusLabels = Object.keys(statusCounts);
    const statusData = statusLabels.map((key) => statusCounts[key]);
    const statusColors = statusLabels.map((status) => {
      switch (status) {
        case "New":
          return "#3B82F6"; // Blue

        case "Contacted":
          return "#0EA5E9"; // Light Blue

        case "Interested":
          return "#14B8A6"; // Teal

        case "Demo Scheduled":
          return "#8B5CF6"; // Purple

        case "Demo Completed":
          return "#6366F1"; // Indigo

        case "Qualified":
          return "#10B981"; // Green

        case "Quotation Sent":
          return "#F59E0B"; // Amber

        case "Quotation Revised":
          return "#D97706"; // Dark Amber

        case "Negotiation / Follow-up":
          return "#EC4899"; // Pink

        case "Decision Pending":
          return "#A78BFA"; // Light Purple

        case "Won (Order Received)":
          return "#16A34A"; // Strong green

        case "Lost":
          return "#DC2626"; // Red

        case "Disqualified / Invalid Lead":
          return "#6B7280"; // Gray

        // Existing quality statuses
        case "Very Good":
          return "#22C55E"; // Green
        case "Average":
          return "#FACC15"; // Yellow
        case "Poor":
          return "#F97316"; // Orange
        case "Denied":
          return "#6B7280"; // Gray

        default:
          return "#9CA3AF"; // Default gray
      }
    });

    const campaignLabels = CAMPAIGN_DEFINITIONS
      .filter((def) => campaignCounts[def.value] > 0)
      .map((def) => def.label);
    const campaignData = CAMPAIGN_DEFINITIONS
      .filter((def) => campaignCounts[def.value] > 0)
      .map((def) => campaignCounts[def.value]);
    const campaignColors = CAMPAIGN_DEFINITIONS
      .filter((def) => campaignCounts[def.value] > 0)
      .map((def) => def.color);

    setChartData({
      status: {
        labels: statusLabels,
        datasets: [
          {
            data: statusData,
            backgroundColor: statusColors,
            borderColor: "#FFFFFF",
            borderWidth: 2,
          },
        ],
      },
      campaign: {
        labels: campaignLabels,
        datasets: [
          {
            data: campaignData,
            backgroundColor: campaignColors,
            borderColor: "#FFFFFF",
            borderWidth: 2,
          },
        ],
      },
    });
  }, [customers, statusStats, campaignStats]);

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          font: {
            size: 14,
            family: "sans-serif",
          },
          boxWidth: 20,
          padding: 20,
        },
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const label = context.label || "";
            const value = context.parsed || 0;
            const total = context.dataset.data.reduce(
              (sum, val) => sum + val,
              0
            );
            const percentage = ((value / total) * 100).toFixed(1);
            return `${label}: ${value} (${percentage}%)`;
          },
        },
      },
    },
    layout: {
      padding: {
        top: 20,
        bottom: 20,
      },
    },
  };

  if (hideStatusChart) {
    const campaignTotal = (chartData.campaign.datasets?.[0]?.data || []).reduce(
      (sum, val) => sum + Number(val || 0),
      0
    );
    const activeDefs = (chartData.campaign.labels || []).map((label, idx) => ({
      label,
      color: chartData.campaign.datasets?.[0]?.backgroundColor?.[idx] || "#94a3b8",
      value: Number(chartData.campaign.datasets?.[0]?.data?.[idx] || 0),
    }));

    const doughnutOptions = {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "66%",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const label = context.label || "";
              const value = context.parsed || 0;
              const percentage =
                campaignTotal > 0 ? ((value / campaignTotal) * 100).toFixed(1) : "0.0";
              return `${label}: ${value} (${percentage}%)`;
            },
          },
        },
      },
    };

    if (!chartData.campaign.labels || chartData.campaign.labels.length === 0) {
      if (
        (!tagStats || tagStats.length === 0) &&
        (!statusStats || statusStats.length === 0)
      ) {
        return null;
      }
    }

    const sortedTags = Array.isArray(tagStats)
      ? [...tagStats].filter((t) => Number(t?.count || 0) > 0)
      : [];
    const MAX_TAG_SLICES = 8;
    const topTags = sortedTags.slice(0, MAX_TAG_SLICES);
    const otherTagsCount = sortedTags
      .slice(MAX_TAG_SLICES)
      .reduce((sum, t) => sum + Number(t.count || 0), 0);
    const tagSlices =
      otherTagsCount > 0
        ? [...topTags, { tag: "Other", count: otherTagsCount }]
        : topTags;
    const tagTotal = tagSlices.reduce((sum, t) => sum + Number(t.count || 0), 0);

    const tagChartData = {
      labels: tagSlices.map((t) => t.tag),
      datasets: [
        {
          data: tagSlices.map((t) => Number(t.count || 0)),
          backgroundColor: tagSlices.map((t, i) => getTagChartColor(t.tag, i)),
          borderColor: "#FFFFFF",
          borderWidth: 2,
        },
      ],
    };

    const getCustomerStatusColor = (raw) => {
      const k = String(raw || "").trim().toLowerCase();
      if (k === "very good") return "#10B981";
      if (k === "average") return "#F59E0B";
      if (k === "poor") return "#F97316";
      if (k === "denied") return "#F43F5E";
      if (k === "invalid") return "#64748B";
      if (k === "new") return "#3B82F6";
      return "#94A3B8";
    };

    const statusSlices = (Array.isArray(statusStats) ? statusStats : [])
      .filter((r) => String(r?.status || "").trim() && Number(r?.count || 0) > 0)
      .map((r) => ({
        status: String(r.status).trim(),
        count: Number(r.count || 0),
      }))
      .sort((a, b) => b.count - a.count);
    const statusTotal = statusSlices.reduce((sum, s) => sum + s.count, 0);

    const statusChartData = {
      labels: statusSlices.map((s) => s.status),
      datasets: [
        {
          data: statusSlices.map((s) => s.count),
          backgroundColor: statusSlices.map((s) => getCustomerStatusColor(s.status)),
          borderColor: "#FFFFFF",
          borderWidth: 2,
        },
      ],
    };

    const makeDoughnutOpts = (totalVal) => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: "66%",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const label = context.label || "";
              const value = context.parsed || 0;
              const percentage =
                totalVal > 0 ? ((value / totalVal) * 100).toFixed(1) : "0.0";
              return `${label}: ${value} (${percentage}%)`;
            },
          },
        },
      },
    });

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        {chartData.campaign.labels && chartData.campaign.labels.length > 0 && (
          <div className="flex flex-col items-center gap-4 py-2">
            <h4 className="text-base font-bold text-slate-900 text-center">
              Lead campaign distribution
            </h4>
            <div className="relative h-44 w-44 shrink-0">
              <Doughnut data={chartData.campaign} options={doughnutOptions} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums leading-none">
                  {campaignTotal}
                </span>
                <span className="mt-1 text-[11px] font-medium text-slate-500">
                  Total leads
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs w-full max-w-[300px]">
              {activeDefs.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-slate-700 truncate">
                      {item.label}
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tagSlices.length > 0 && (
          <div className="flex flex-col items-center gap-4 pt-6 lg:pt-2 lg:pl-6">
            <h4 className="text-base font-bold text-slate-900 text-center">
              Tag distribution
            </h4>
            <div className="relative h-44 w-44 shrink-0">
              <Doughnut
                data={tagChartData}
                options={makeDoughnutOpts(tagTotal)}
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums leading-none">
                  {tagTotal}
                </span>
                <span className="mt-1 text-[11px] font-medium text-slate-500">
                  Tagged
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs w-full max-w-[300px]">
              {tagSlices.map((item, i) => (
                <div
                  key={item.tag}
                  className="flex items-center justify-between gap-2 min-w-0"
                  title={`${item.tag}: ${item.count}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: getTagChartColor(item.tag, i) }}
                    />
                    <span className="font-medium text-slate-700 truncate">
                      {item.tag}
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {statusSlices.length > 0 && (
          <div className="flex flex-col items-center gap-4 pt-6 lg:pt-2 lg:pl-6">
            <h4 className="text-base font-bold text-slate-900 text-center">
              Customer status distribution
            </h4>
            <div className="relative h-44 w-44 shrink-0">
              <Doughnut
                data={statusChartData}
                options={makeDoughnutOpts(statusTotal)}
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums leading-none">
                  {statusTotal}
                </span>
                <span className="mt-1 text-[11px] font-medium text-slate-500">
                  Total leads
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs w-full max-w-[300px]">
              {statusSlices.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between gap-2 min-w-0"
                  title={`${item.status}: ${item.count}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                      style={{
                        backgroundColor: getCustomerStatusColor(item.status),
                      }}
                    />
                    <span className="font-medium text-slate-700 truncate">
                      {item.status}
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      {!hideStatusChart &&
        chartData.status.labels &&
        chartData.status.labels.length > 0 && (
          <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 aspect-w-1 aspect-h-1">
            <h4 className="text-center font-bold mb-4 text-gray-800">
              Customer Status Breakdown
            </h4>
            <div className="h-64 sm:h-80">
              <Pie data={chartData.status} options={chartOptions} />
            </div>
          </div>
        )}
      {chartData.campaign.labels && chartData.campaign.labels.length > 0 && (
        <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 aspect-w-1 aspect-h-1">
          <h4 className="text-center font-bold mb-4 text-gray-800">
            Lead Campaign Distribution
          </h4>
          <div className="h-64 sm:h-80">
            <Pie data={chartData.campaign} options={chartOptions} />
          </div>
        </div>
      )}
    </div>
  );
}
