  
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";

import { isGemRole } from "@/lib/isGemRole";
import { isSalesRole } from "@/lib/isSalesRole";
import SearchableTagMultiSelect from "@/components/Customers/SearchableTagMultiSelect";
import {
  getTlTagOptions,
  mergeMissingTagOptions,
  normalizeLegacyPostponingTagLabel,
  tagEquivalenceKey,
} from "@/utils/tlFollowupTagOptions";

function parseTagList(raw) {
  return String(raw ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map(normalizeLegacyPostponingTagLabel);
}

function isSameFollowupTag(a, b) {
  return tagEquivalenceKey(a) === tagEquivalenceKey(b);
}

function isRunningOrderTag(tag) {
  const k = tagEquivalenceKey(tag);
  return k === "runningorder" || k === "runningorders";
}

function isReceivedOrderTag(tag) {
  const k = tagEquivalenceKey(tag);
  return /^receivedorder\d*$/.test(k) || /^orderreceived\d*$/.test(k);
}

function getReceivedOrderNumberFromTag(tag) {
  const match = String(tag || "").match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function countSavedReceivedOrders(history) {
  if (!Array.isArray(history) || history.length === 0) return 0;
  const chrono = [...history].sort((a, b) => {
    const aTs = new Date(a.time_stamp || a.followed_date || 0).getTime();
    const bTs = new Date(b.time_stamp || b.followed_date || 0).getTime();
    return aTs - bTs;
  });
  let count = 0;
  let prevWasReceived = false;
  for (const row of chrono) {
    const tags = parseTagList(row.multi_tag);
    const recvTag = tags.find((t) => isReceivedOrderTag(t));
    if (recvTag) {
      const explicitNum = getReceivedOrderNumberFromTag(recvTag);
      if (explicitNum > count) {
        count = explicitNum;
      } else if (!prevWasReceived) {
        count += 1;
      }
      prevWasReceived = true;
    } else if (tags.length > 0) {
      prevWasReceived = false;
    }
  }
  return count;
}

function isRepeatOrderTag(tag) {
  const k = tagEquivalenceKey(tag);
  return k === "repeatorderrunning" || k === "repeatorder";
}

function isCancelOrderTag(tag) {
  const k = tagEquivalenceKey(tag);
  return k === "cancelorder";
}

function isOrderLifecycleTag(tag) {
  return (
    isRunningOrderTag(tag) ||
    isReceivedOrderTag(tag) ||
    isRepeatOrderTag(tag) ||
    isCancelOrderTag(tag)
  );
}

function getActiveOrderLifecycleTag(selectedTags = []) {
  for (let i = selectedTags.length - 1; i >= 0; i--) {
    if (isOrderLifecycleTag(selectedTags[i])) {
      return selectedTags[i];
    }
  }
  return null;
}

function isFollowupTagSelected(selectedTags, tag) {
  return selectedTags.some((t) => isSameFollowupTag(t, tag));
}

function latestSalesTagsFromHistory(history) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const sorted = [...history].sort((a, b) => {
    const aTs = new Date(a.time_stamp || a.followed_date || 0).getTime();
    const bTs = new Date(b.time_stamp || b.followed_date || 0).getTime();
    return bTs - aTs;
  });
  for (const row of sorted) {
    const parsed = parseTagList(row.multi_tag);
    if (parsed.length > 0) return parsed;
  }
  return [];
}

export default function FollowupForm({ customerId, userRole = "" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isFromUpcoming = searchParams.get("source") === "upcoming";
  const isServiceSupport = userRole === "SERVICE SUPPORT";
  const isGEM = isGemRole(userRole);
  const isRestrictedRole = isServiceSupport || isGEM;
  const isExactSales = String(userRole || "").trim().toUpperCase() === "SALES";
  const [formData, setFormData] = useState({
    followed_date: "",
    next_followup_date: "",
    service_next_followup: "",
    gem_next_followup: "",
    notes: "",
    communication_mode: "",
    call_status: "New",
    status: "",
    multi_tag: [],
    stage: "",
    purpose: "",
    expected_date: "",
    municipal_state: "",
    municipal_designation: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customerCurrentStage, setCustomerCurrentStage] = useState("New");
  const [lastFollowedDate, setLastFollowedDate] = useState(null);
  const [customerCreatedAt, setCustomerCreatedAt] = useState(null);
  const [isLoadingCustomer, setIsLoadingCustomer] = useState(true);
  const [hasOrder, setHasOrder] = useState(false);
  const [alreadyContacted, setAlreadyContacted] = useState(false);
  const [savedOrderTag, setSavedOrderTag] = useState(null);
  const [orderTagStack, setOrderTagStack] = useState([]);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [stateDropdownOpen, setStateDropdownOpen] = useState(false);
  const stateContainerRef = useRef(null);
  const [notesLanguage, setNotesLanguage] = useState(isExactSales ? "en" : "");

  // Languages supported by Google Input Tools (GOOGLE_ITC map in transliterate API)
  const notesLanguageOptions = [
    { code: "en", name: "English" },
    { code: "as", name: "Assamese" },
    { code: "bn", name: "Bengali" },
    { code: "gu", name: "Gujarati" },
    { code: "gom", name: "Konkani" },
    { code: "hi", name: "Hindi" },
    { code: "kn", name: "Kannada" },
    { code: "mai", name: "Maithili" },
    { code: "ml", name: "Malayalam" },
    { code: "mr", name: "Marathi" },
    { code: "ne", name: "Nepali" },
    { code: "or", name: "Odia" },
    { code: "pa", name: "Punjabi" },
    { code: "sa", name: "Sanskrit" },
    { code: "sd", name: "Sindhi" },
    { code: "si", name: "Sinhala" },
    { code: "ta", name: "Tamil" },
    { code: "te", name: "Telugu" },
    { code: "ur", name: "Urdu" },
  ];

  const notesTextareaRef = useRef(null);
  const notesFetchTimerRef = useRef(null);
  const XLIT_API = "/api/transliterate/tl/";

  const fetchTransliteration = async (phrase, lang) => {
    if (!phrase || !lang || lang === "en") return [];
    try {
      const res = await fetch(
        `${XLIT_API}${lang}/${encodeURIComponent(phrase.trim()).replace(".", "%2E")}`
      );
      const data = await res.json();
      return data?.result?.length ? data.result : [];
    } catch {
      return [];
    }
  };

  const transliterateFullText = async (text, lang) => {
    if (!text || lang === "en") return text;

    const regex = /[a-zA-Z]+(?:\s+[a-zA-Z]+)*/g;
    let result = text;
    const matches = [...text.matchAll(regex)];

    for (let i = matches.length - 1; i >= 0; i--) {
      const match = matches[i];
      const suggestions = await fetchTransliteration(match[0], lang);
      if (suggestions[0]) {
        result =
          result.slice(0, match.index) +
          suggestions[0] +
          result.slice(match.index + match[0].length);
      }
    }

    return result;
  };

  const [notesSuggestions, setNotesSuggestions] = useState([]);
  const [notesSuggestionIndex, setNotesSuggestionIndex] = useState(0);
  const [notesPhraseRange, setNotesPhraseRange] = useState({ start: -1, end: -1 });
  const [isNotesTransliterating, setIsNotesTransliterating] = useState(false);

  const getRomanPhraseBeforeCursor = (text, cursorPos) => {
    const textBefore = text.slice(0, cursorPos);
    const lastBreak = Math.max(
      textBefore.lastIndexOf(" "),
      textBefore.lastIndexOf("\n"),
      -1
    );
    const phraseStart = lastBreak + 1;
    const phrase = textBefore.slice(phraseStart);
    if (!phrase || !/^[a-zA-Z\s]+$/.test(phrase)) return null;
    return { phrase, start: phraseStart, end: cursorPos };
  };

  const loadNotesSuggestions = (text, cursorPos, lang) => {
    if (lang === "en") {
      setNotesSuggestions([]);
      return;
    }

    clearTimeout(notesFetchTimerRef.current);
    notesFetchTimerRef.current = setTimeout(async () => {
      const info = getRomanPhraseBeforeCursor(text, cursorPos);
      if (!info?.phrase.trim()) {
        setNotesSuggestions([]);
        setNotesPhraseRange({ start: -1, end: -1 });
        return;
      }

      const suggestions = await fetchTransliteration(info.phrase, lang);
      if (suggestions.length) {
        setNotesPhraseRange({ start: info.start, end: info.end });
        setNotesSuggestions(suggestions);
        setNotesSuggestionIndex(0);
      } else {
        setNotesSuggestions([]);
        setNotesPhraseRange({ start: -1, end: -1 });
      }
    }, 120);
  };

  const applyNotesSuggestion = (suffixChar = " ", index = notesSuggestionIndex) => {
    const replacement = notesSuggestions[index] ?? notesSuggestions[0];
    if (!replacement || notesPhraseRange.start < 0) return;

    const fullText = notesTextareaRef.current?.value ?? formData.notes;
    const { start, end } = notesPhraseRange;
    const newText =
      fullText.slice(0, start) +
      replacement +
      suffixChar +
      fullText.slice(end);

    setFormData((prev) => ({ ...prev, notes: newText }));
    setNotesCursor(start + replacement.length + suffixChar.length);
    setNotesSuggestions([]);
    setNotesPhraseRange({ start: -1, end: -1 });
  };

  const handleNotesLanguageChange = async (e) => {
    const newLang = e.target.value;
    const currentNotes = formData.notes;
    setNotesLanguage(newLang);
    setNotesSuggestions([]);

    if (!currentNotes.trim() || newLang === "en") return;

    setIsNotesTransliterating(true);
    try {
      const converted = await transliterateFullText(currentNotes, newLang);
      setFormData((prev) => ({ ...prev, notes: converted }));
    } finally {
      setIsNotesTransliterating(false);
    }
  };

  const handleNotesChange = (e) => {
    handleChange(e);
    const { value, selectionStart } = e.target;
    loadNotesSuggestions(value, selectionStart ?? value.length, notesLanguage);
  };

  const handleNotesKeyDown = (e) => {
    if (notesLanguage === "en") return;

    if (notesSuggestions.length > 0) {
      if (e.key === " " || e.key === "Tab") {
        e.preventDefault();
        applyNotesSuggestion(" ");
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        applyNotesSuggestion("\n");
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        setNotesSuggestionIndex(
          (prev) => (prev + 1) % notesSuggestions.length
        );
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        setNotesSuggestionIndex(
          (prev) => (prev - 1 + notesSuggestions.length) % notesSuggestions.length
        );
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setNotesSuggestions([]);
        return;
      }
    }
  };

  const [notesCursor, setNotesCursor] = useState(null);

  useEffect(() => {
    if (notesCursor !== null && notesTextareaRef.current) {
      notesTextareaRef.current.selectionStart = notesCursor;
      notesTextareaRef.current.selectionEnd = notesCursor;
      setNotesCursor(null);
    }
  }, [formData.notes, notesCursor]);

  const INDIAN_STATES = useMemo(
    () => [
      "Andhra Pradesh",
      "Arunachal Pradesh",
      "Assam",
      "Bihar",
      "Chhattisgarh",
      "Delhi",
      "Goa",
      "Gujarat",
      "Haryana",
      "Himachal Pradesh",
      "Jharkhand",
      "Karnataka",
      "Kerala",
      "Madhya Pradesh",
      "Maharashtra",
      "Manipur",
      "Meghalaya",
      "Mizoram",
      "Nagaland",
      "Odisha",
      "Punjab",
      "Rajasthan",
      "Sikkim",
      "Tamil Nadu",
      "Telangana",
      "Tripura",
      "Uttar Pradesh",
      "Uttarakhand",
      "West Bengal",
    ],
    []
  );

  const filteredStates = useMemo(() => {
    const q = String(formData.municipal_state || "").trim().toLowerCase();
    if (!q) return INDIAN_STATES;
    return INDIAN_STATES.filter((st) => st.toLowerCase().includes(q));
  }, [INDIAN_STATES, formData.municipal_state]);

  useEffect(() => {
    if (!stateDropdownOpen) return;
    const handleOutside = (e) => {
      if (
        stateContainerRef.current &&
        !stateContainerRef.current.contains(e.target)
      ) {
        setStateDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [stateDropdownOpen]);

  const callStatusList = [
    "New",
    "Not Contacted",
    "Ringing",
    "Not Response",
    "Switch Off",
    "Language Issue",
    "Wrong Number",
    "Not Reachable",
    "Contacted",
  ];
  const statusList = ["Very Good", "Average", "Poor", "Denied", "Invalid"];
  const baseTagOptions = [
    "Running Order",
    "Received Order",
    "Strong Follow-Up",
    "Cancel Order",
    "Repeat Order",
    "Repeat Order Running",
    "Payment Follow-Up",
    "Visiting Office",
    "Reseller",
    "Contractor",
    "Municipal",
    "Trucks Follow-Up",
    "Service Issues",
    "Online Demo",
    "Prime",
  ];
  const SALES_HIDDEN_TAG_KEYS = useMemo(
    () => new Set(["contractor", "municipal", "prime", "reseller"]),
    []
  );
  const tagOptions = useMemo(
    () =>
      isExactSales
        ? baseTagOptions.filter(
            (t) => !SALES_HIDDEN_TAG_KEYS.has(tagEquivalenceKey(t))
          )
        : [...baseTagOptions],
    [isExactSales, SALES_HIDDEN_TAG_KEYS]
  );
  const activeOrderTag = useMemo(
    () => getActiveOrderLifecycleTag(formData.multi_tag),
    [formData.multi_tag],
  );
  const nextReceivedOrderLabel = useMemo(() => {
    if (!isExactSales) return "Received Order";
    if (newOrderCount <= 0) return "Received Order";
    return `Received Order ${newOrderCount + 1}`;
  }, [isExactSales, newOrderCount]);

  const isPrimeSelected = useMemo(
    () => formData.multi_tag.some((t) => tagEquivalenceKey(t) === "prime"),
    [formData.multi_tag]
  );

  const PRIME_BLOCKED_KEYS = useMemo(
    () => new Set(["strongfollowup", "contractor", "reseller", "municipal"]),
    []
  );

  const visibleTagOptions = useMemo(() => {
    const gateTag = isExactSales ? savedOrderTag : activeOrderTag;
    if (gateTag && isRunningOrderTag(gateTag)) {
      return [
        isExactSales && newOrderCount > 0
          ? nextReceivedOrderLabel
          : "Received Order",
        "Cancel Order",
      ];
    }
    if (gateTag && isReceivedOrderTag(gateTag)) {
      return ["Repeat Order Running"];
    }
    if (gateTag && isRepeatOrderTag(gateTag)) {
      return [
        isExactSales ? nextReceivedOrderLabel : "Received Order",
        "Cancel Order",
      ];
    }
    if (isExactSales && isPrimeSelected) {
      return tagOptions.filter(
        (t) => !PRIME_BLOCKED_KEYS.has(tagEquivalenceKey(t))
      );
    }
    return tagOptions;
  }, [
    activeOrderTag,
    tagOptions,
    isExactSales,
    savedOrderTag,
    nextReceivedOrderLabel,
    newOrderCount,
    isPrimeSelected,
    PRIME_BLOCKED_KEYS,
  ]);
  const stageOptions = [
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
    "Disqualified / Invalid Lead"
  ];

  // ✅ Format datetime for <input type="datetime-local"> in IST (Asia/Kolkata)
  const formatISTDateTime = (date) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    const hour = parts.find((p) => p.type === "hour")?.value;
    const minute = parts.find((p) => p.type === "minute")?.value;
    return `${year}-${month}-${day}T${hour}:${minute}`;
  };

  // ✅ Get min and max datetime for last 24 hours (in IST)
  const getFollowedDateLimits = () => {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return {
      min: formatISTDateTime(twentyFourHoursAgo),
      max: formatISTDateTime(now),
    };
  };

  const followedDateLimits = getFollowedDateLimits();

  // Calculate min/max for Next Follow-up Date based on lead age (from customer creation date) and stage
  // If source=upcoming → always 15 days (bypass 7-day restriction)
  // If stage is "Won (Order Received)" → max 15 days from now
  // If customer has an order → max 15 days from now (skip validation)
  // < 7 days old  → max 48 hours from now
  // >= 7 days old → max 15 days from now
  const nextFollowupDateLimits = useMemo(() => {
    const now = new Date();
    const minDate = formatISTDateTime(now);

    // If navigated from Upcoming Enquiry section, always allow 15 days
    if (isFromUpcoming) {
      return {
        min: minDate,
        max: formatISTDateTime(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)),
        isNewLead: false,
      };
    }

    // If customer already has an order, allow 15 days
    if (hasOrder) {
      return {
        min: minDate,
        max: formatISTDateTime(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)),
        isNewLead: false,
      };
    }

    // If stage is "Won (Order Received)", allow 15 days
    if (formData.stage === "Won (Order Received)") {
      return {
        min: minDate,
        max: formatISTDateTime(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)),
        isNewLead: false,
      };
    }

    if (customerCreatedAt) {
      const createdDate = new Date(customerCreatedAt);
      const leadAgeInDays = (now - createdDate) / (1000 * 60 * 60 * 24);

      if (leadAgeInDays < 7) {
        // Fresh lead: restrict to 48 hours max
        return {
          min: minDate,
          max: formatISTDateTime(new Date(now.getTime() + 48 * 60 * 60 * 1000)),
          isNewLead: true,
        };
      } else {
        // Old lead: allow up to 15 days
        return {
          min: minDate,
          max: formatISTDateTime(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)),
          isNewLead: false,
        };
      }
    }

    // Still loading — strict 48 hour fallback
    return {
      min: minDate,
      max: formatISTDateTime(new Date(now.getTime() + 48 * 60 * 60 * 1000)),
      isNewLead: true,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerCreatedAt, hasOrder, isFromUpcoming, formData.stage]);

  // GEM follow-up always allows 15 days (not tied to lead-age 48h rule)
  const gemFollowupDateLimits = useMemo(() => {
    const now = new Date();
    return {
      min: formatISTDateTime(now),
      max: formatISTDateTime(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)),
    };
  }, []);

  // Fetch customer's current stage, status, comm_mode from database
  useEffect(() => {
    const fetchCustomerData = async () => {
      try {
        const [stageResponse, followupResponse] = await Promise.all([
          fetch(`/api/customers/${customerId}`),
          fetch(`/api/followup/${customerId}`)
        ]);

        let latestCommMode = "";
        let salesTagsFromHistory = [];
        let contactedInHistory = false;

        // Fetch last comm_mode and followed_date from followup history
        if (followupResponse.ok) {
          const followupData = await followupResponse.json();
          if (followupData.history && followupData.history.length > 0) {
            const lastFollowup = followupData.history[0];
            if (lastFollowup.followed_date) {
              setLastFollowedDate(lastFollowup.followed_date);
            }
            if (lastFollowup.comm_mode) {
              latestCommMode = lastFollowup.comm_mode;
            }
            if (isExactSales) {
              contactedInHistory = followupData.history.some(
                (h) =>
                  String(h.call_status || "").trim().toLowerCase() ===
                  "contacted"
              );
            }
            if (!isServiceSupport && !isGEM) {
              salesTagsFromHistory = latestSalesTagsFromHistory(
                followupData.history,
              );
            }
          }
        }

        if (isExactSales) {
          salesTagsFromHistory = salesTagsFromHistory.filter(
            (t) => tagEquivalenceKey(t) !== "prime"
          );
          setAlreadyContacted(contactedInHistory);
          const initialOrderTag = getActiveOrderLifecycleTag(salesTagsFromHistory);
          const lockableTag =
            initialOrderTag && !isCancelOrderTag(initialOrderTag)
              ? initialOrderTag
              : null;
          setSavedOrderTag(lockableTag);
          setOrderTagStack(lockableTag ? [lockableTag] : []);
        }

        if (stageResponse.ok) {
          const stageData = await stageResponse.json();
          const dbStage = stageData.stage || "New";
          const serviceStage = stageData.service_stage || "New";
          const serviceStatus = stageData.service_status || "";
          const gemStage = stageData.gem_stage || "New";
          const gemStatus = stageData.gem_status || "";
          const serviceTags = parseTagList(stageData.service_tags);
          const gemTags = parseTagList(stageData.gem_tags);

          setCustomerCurrentStage(
            isServiceSupport ? serviceStage : isGEM ? gemStage : dbStage,
          );
          setCustomerCreatedAt(stageData.date_created || null);
          setHasOrder(stageData.has_order === 1 || stageData.has_order === true);
          const fetchedOrderCount = Number(stageData.order_count || 0);
          if (isExactSales) {
            setNewOrderCount(fetchedOrderCount);
          }

          if (stageData.notes_language) {
            setNotesLanguage(stageData.notes_language);
          }

          const fetchedStage = isServiceSupport
            ? serviceStage
            : isGEM
              ? gemStage
              : dbStage;
          const nextSalesTags =
            isExactSales &&
            fetchedOrderCount >= 3 &&
            !salesTagsFromHistory.some(
              (t) => tagEquivalenceKey(t) === "prime"
            )
              ? [...salesTagsFromHistory, "Prime"]
              : salesTagsFromHistory;
          setFormData((prev) => ({
            ...prev,
            call_status:
              isExactSales && contactedInHistory
                ? "Contacted"
                : prev.call_status,
            expected_date: "",
            stage: fetchedStage === "New" ? "" : fetchedStage,
            status: isServiceSupport
              ? serviceStatus
              : isGEM
                ? gemStatus
                : prev.status,
            multi_tag: isServiceSupport
              ? serviceTags
              : isGEM
                ? gemTags
                : nextSalesTags,
          }));
        }
      } catch (error) {
        console.error("Error fetching customer data:", error);
        setCustomerCurrentStage("New");
      } finally {
        setIsLoadingCustomer(false);
      }
    };

    if (customerId) {
      fetchCustomerData();
    }
  }, [customerId, isServiceSupport, isGEM]);

  // Re-calculate limits when customerCreatedAt changes (triggers re-render automatically via state)

  useEffect(() => {
    const now = new Date();
    setFormData((prevData) => ({
      ...prevData,
      followed_date: formatISTDateTime(now),
      next_followup_date: formatISTDateTime(now),
      service_next_followup: formatISTDateTime(now),
      gem_next_followup: formatISTDateTime(now),
    }));
  }, []);

  const availableStages = useMemo(() => {
    if (isExactSales && alreadyContacted) {
      return [...stageOptions, "Not Reachable", "Not Contacted"];
    }
    return stageOptions;
  }, [isExactSales, alreadyContacted]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "next_followup_date" && value) {
      const maxDate = nextFollowupDateLimits.max ? new Date(nextFollowupDateLimits.max) : null;

      // Only block future dates beyond max
      if (maxDate && new Date(value) > maxDate) {
        if (nextFollowupDateLimits.isNewLead) {
          toast.error("This lead is less than 7 days old — you can only schedule a follow-up within the next 48 hours.");
        } else {
          toast.error("You can schedule a follow-up for a maximum of 15 days from now.");
        }
        setFormData({ ...formData, [name]: nextFollowupDateLimits.max });
        return;
      }
    }

    if (name === "gem_next_followup" && value) {
      const maxDate = gemFollowupDateLimits.max
        ? new Date(gemFollowupDateLimits.max)
        : null;

      if (maxDate && new Date(value) > maxDate) {
        toast.error("You can schedule a GEM follow-up for a maximum of 15 days from now.");
        setFormData({ ...formData, [name]: gemFollowupDateLimits.max });
        return;
      }
    }

    if (name === "call_status") {
      setFormData((prev) => ({
        ...prev,
        call_status: value,
        stage:
          value === "Contacted"
            ? prev.stage ||
              (customerCurrentStage && customerCurrentStage !== "New"
                ? customerCurrentStage
                : "")
            : "",
      }));
      return;
    }

    setFormData({ ...formData, [name]: value });
  };

  const isCurrentOrderTagLocked =
    isExactSales &&
    Boolean(savedOrderTag) &&
    orderTagStack.length <= 1 &&
    Boolean(activeOrderTag) &&
    isSameFollowupTag(activeOrderTag, savedOrderTag);

  const handleTagChange = (tag) => {
    if (
      isExactSales &&
      isOrderLifecycleTag(tag) &&
      isFollowupTagSelected(formData.multi_tag, tag)
    ) {
      // Cannot remove the saved base order tag
      if (
        savedOrderTag &&
        orderTagStack.length <= 1 &&
        isSameFollowupTag(tag, savedOrderTag)
      ) {
        return;
      }

      const nextStack =
        orderTagStack.length > 0 ? orderTagStack.slice(0, -1) : [];
      const fallbackTag = nextStack.length > 0 ? nextStack[nextStack.length - 1] : null;
      setOrderTagStack(nextStack);

      setFormData((prev) => {
        const withoutOrder = prev.multi_tag.filter(
          (t) => !isOrderLifecycleTag(t)
        );
        return {
          ...prev,
          multi_tag: fallbackTag ? [...withoutOrder, fallbackTag] : withoutOrder,
        };
      });
      return;
    }

    if (
      isExactSales &&
      isOrderLifecycleTag(tag) &&
      !isFollowupTagSelected(formData.multi_tag, tag)
    ) {
      setOrderTagStack((prev) => {
        const last = prev[prev.length - 1];
        if (last && isSameFollowupTag(last, tag)) return prev;
        return [...prev, tag];
      });
    }

    setFormData((prev) => {
      let newTags = [...prev.multi_tag];

      if (tag === "N/A") {
        newTags = newTags.includes("N/A") ? [] : ["N/A"];
      } else {
        if (newTags.includes("N/A")) {
          newTags = newTags.filter((t) => t !== "N/A");
        }

        if (isOrderLifecycleTag(tag)) {
          if (isFollowupTagSelected(newTags, tag)) {
            newTags = newTags.filter((t) => !isOrderLifecycleTag(t));
          } else {
            newTags = newTags.filter((t) => !isOrderLifecycleTag(t));
            newTags.push(tag);
          }
        } else if (isFollowupTagSelected(newTags, tag)) {
          newTags = newTags.filter((t) => !isSameFollowupTag(t, tag));
        } else {
          if (
            isExactSales &&
            tagEquivalenceKey(tag) !== "prime" &&
            PRIME_BLOCKED_KEYS.has(tagEquivalenceKey(tag)) &&
            newTags.some((t) => tagEquivalenceKey(t) === "prime")
          ) {
            return prev;
          }
          newTags = newTags.filter((t) => !isSameFollowupTag(t, tag));
          if (isExactSales && tagEquivalenceKey(tag) === "prime") {
            newTags = newTags.filter(
              (t) => !PRIME_BLOCKED_KEYS.has(tagEquivalenceKey(t))
            );
          }
          newTags.push(tag);
        }
      }

      return {
        ...prev,
        multi_tag: newTags,
        ...(isExactSales && (isRunningOrderTag(tag) || isRepeatOrderTag(tag))
          ? { expected_date: "" }
          : {}),
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isExactSales && !notesLanguage) {
      toast.error("Please select a language.");
      return;
    }

    if (!formData.call_status && !(isExactSales && alreadyContacted)) {
      toast.error("Please select call status.");
      return;
    }

    const isContacted =
      formData.call_status === "Contacted" || (isExactSales && alreadyContacted);
    const hasExpectedDateTagSelected = formData.multi_tag.some(
      (t) => isRunningOrderTag(t) || isRepeatOrderTag(t)
    );
    const hasMunicipalSelected = formData.multi_tag.some(
      (t) => tagEquivalenceKey(t) === "municipal"
    );

    if (isExactSales && isContacted && hasExpectedDateTagSelected && !formData.expected_date) {
      toast.error("Please select expected date.");
      return;
    }

    if (isExactSales && isContacted && hasMunicipalSelected) {
      if (!formData.municipal_state.trim()) {
        toast.error("Please enter state.");
        return;
      }
      if (!formData.municipal_designation.trim()) {
        toast.error("Please enter designation.");
        return;
      }
    }

    if (isServiceSupport && isContacted) {
      if (!formData.status) {
        toast.error("Please select service status.");
        return;
      }
      if (!formData.stage) {
        toast.error("Please select service stage.");
        return;
      }
    }

    if (isGEM && isContacted) {
      if (!formData.status) {
        toast.error("Please select GEM status.");
        return;
      }
      if (!formData.stage) {
        toast.error("Please select GEM stage.");
        return;
      }
    }

    if (isGEM && formData.gem_next_followup) {
      const selected = new Date(formData.gem_next_followup);
      const maxDate = gemFollowupDateLimits.max
        ? new Date(gemFollowupDateLimits.max)
        : null;

      if (maxDate && selected > maxDate) {
        toast.error("You can schedule a GEM follow-up for a maximum of 15 days from now.");
        return;
      }
    }

    // Final validation for next_followup_date before submitting
    const isClosedStage =
      formData.stage === "Lost" ||
      formData.stage === "Disqualified / Invalid Lead";
    if (
      isContacted &&
      !isClosedStage &&
      formData.status !== "Denied" &&
      formData.status !== "Invalid" &&
      formData.next_followup_date
    ) {
      const selected = new Date(formData.next_followup_date);
      const maxDate = nextFollowupDateLimits.max ? new Date(nextFollowupDateLimits.max) : null;

      if (maxDate && selected > maxDate) {
        if (nextFollowupDateLimits.isNewLead) {
          toast.error("This lead is less than 7 days old — you can only schedule a follow-up within the next 48 hours.");
        } else {
          toast.error("You can schedule a follow-up for a maximum of 15 days from now.");
        }
        return;
      }
    }

    setIsSubmitting(true);

    try {
      // ✅ Send datetime-local values directly (no UTC conversion)
      const effectiveMultiTag =
        isExactSales &&
        newOrderCount >= 3 &&
        !formData.multi_tag.some((t) => tagEquivalenceKey(t) === "prime")
          ? [...formData.multi_tag, "Prime"]
          : formData.multi_tag;
      const payload = {
        ...formData,
        call_status: formData.call_status,
        multi_tag: effectiveMultiTag.join(", "),
        notes_language: isExactSales ? "en" : notesLanguage,
      };

      if (isServiceSupport) {
        if (isContacted) {
          payload.service_status = formData.status;
          payload.service_stage = formData.stage;
          payload.service_tags = formData.multi_tag.join(", ");
        }
        delete payload.next_followup_date;
        delete payload.status;
        delete payload.stage;
        delete payload.multi_tag;
        delete payload.gem_next_followup;
      }

      if (isGEM) {
        if (isContacted) {
          payload.gem_status = formData.status;
          payload.gem_stage = formData.stage;
          payload.gem_tags = formData.multi_tag.join(", ");
        }
        delete payload.next_followup_date;
        delete payload.status;
        delete payload.stage;
        delete payload.multi_tag;
        delete payload.service_next_followup;
      }

      // Normal Sales / other roles - gem_next_followup nahi bhejna
      // service_next_followup sirf tab bhejna jab Contacted + status "Denied" ho
      if (!isServiceSupport && !isGEM) {
        if (!isContacted) {
          delete payload.status;
          delete payload.stage;
          delete payload.multi_tag;
          delete payload.next_followup_date;
          delete payload.expected_date;
          delete payload.municipal_state;
          delete payload.municipal_designation;
          if (isExactSales) {
            payload.notes = "";
          }
        } else if (isClosedStage) {
          delete payload.next_followup_date;
        }
        if (!isExactSales || !hasExpectedDateTagSelected) {
          delete payload.expected_date;
        }
        if (!isExactSales || !hasMunicipalSelected) {
          delete payload.municipal_state;
          delete payload.municipal_designation;
        }
        if (isExactSales) {
          delete payload.stage;
        }
        delete payload.gem_next_followup;
        if (!isContacted || formData.status !== "Denied") {
          delete payload.service_next_followup;
        }
      }

      const res = await fetch(`/api/followup/${customerId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const isExactSales =
          String(userRole || "").trim().toUpperCase() === "SALES";
        router.push(
          isExactSales
            ? `/sales-dashboard/view-customer/${customerId}`
            : `/user-dashboard/view-customer/${customerId}`
        );
      } else {
        toast.error("Something went wrong.");
      }
    } catch (error) {
      toast.error("Submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-gray-700">
      {!isExactSales && (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Followed Date (IST) <span className="text-red-500">*</span>
          </label>
          <input
            type="datetime-local"
            name="followed_date"
            value={formData.followed_date}
            onChange={handleChange}
            min={followedDateLimits.min}
            max={followedDateLimits.max}
            className="w-full px-4 py-2 border rounded-lg"
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            You can only select dates from the last 24 hours
          </p>
        </div>
      )}

      {!isExactSales && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-gray-700">Notes</label>
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-600">
                Language <span className="text-red-500">*</span>:
              </label>
              <select
                value={notesLanguage}
                onChange={handleNotesLanguageChange}
                disabled={isNotesTransliterating}
                required
                className="text-sm px-2 py-1 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-gray-400 disabled:opacity-60"
              >
                <option value="">Select Language</option>
                {notesLanguageOptions.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="relative">
            <textarea
              ref={notesTextareaRef}
              name="notes"
              rows={4}
              value={formData.notes}
              onChange={handleNotesChange}
              onKeyDown={handleNotesKeyDown}
              onClick={(e) =>
                loadNotesSuggestions(
                  e.target.value,
                  e.target.selectionStart ?? e.target.value.length,
                  notesLanguage
                )
              }
              disabled={isNotesTransliterating}
              className="w-full px-4 py-2 border rounded-lg disabled:opacity-60"
              required
            />
            {notesSuggestions.length > 0 && notesLanguage !== "en" && (
              <ul className="absolute left-0 right-0 top-full z-50 mt-1 flex flex-wrap gap-1 rounded-md border border-gray-200 bg-white p-1 shadow-lg text-sm">
                {notesSuggestions.map((item, index) => (
                  <li
                    key={`${item}-${index}`}
                    onMouseEnter={() => setNotesSuggestionIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyNotesSuggestion(" ", index);
                    }}
                    className={`cursor-pointer rounded px-2 py-1 ${
                      index === notesSuggestionIndex
                        ? "bg-sky-500 text-white"
                        : "hover:bg-gray-100"
                    }`}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            )}
            {notesLanguage !== "en" && (
              <p className="mt-1 text-xs text-gray-500">
                Type in English letters, use ↑↓ to pick suggestions, Space to confirm
              </p>
            )}
          </div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Communication Mode
        </label>
        <select
          name="communication_mode"
          value={formData.communication_mode}
          onChange={handleChange}
          className="w-full px-4 py-2 border rounded-lg"
          required
        >
          <option value="" disabled>
            Select
          </option>
          <option value="Call">Call</option>
          <option value="WhatsApp">WhatsApp</option>
          <option value="Visit">Visit</option>
          <option value="Email">Email</option>
        </select>
      </div>

      {/* Calling Purpose - Only for SERVICE SUPPORT */}
      {isServiceSupport && (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Calling Purpose <span className="text-red-500">*</span>
          </label>
          <select
            name="purpose"
            value={formData.purpose}
            onChange={handleChange}
            className="w-full px-4 py-2 border rounded-lg"
            required
          >
            <option value="" disabled>Select Purpose</option>
            <option value="Service">Service</option>
            <option value="CAMC">CAMC</option>
            <option value="Installation">Installation</option>
            <option value="Sales">Sales</option>
            <option value="Denied follow-up">Denied follow-up</option>
          </select>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Call Status <span className="text-red-500">*</span>
        </label>
        <select
          name="call_status"
          value={formData.call_status}
          onChange={handleChange}
          className="w-full px-4 py-2 border rounded-lg"
          required
        >
          <option value="" disabled>
            Select Call Status
          </option>
          {callStatusList.map((cs) => (
            <option key={cs} value={cs}>
              {cs}
            </option>
          ))}
        </select>
      </div>

      {/* Customer Status, Stage, Tags & Next Follow-up Date (only when Call Status is Contacted or already contacted) */}
      {(formData.call_status === "Contacted" || (isExactSales && alreadyContacted)) && (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              {isGEM
                ? "GEM Status"
                : isServiceSupport
                  ? "Service Status"
                  : "Customer Status"}
            </label>
            <select
              name="status"
              value={formData.status}
              onChange={handleChange}
              disabled={false}
              className="w-full px-4 py-2 border rounded-lg"
              required
            >
              <option value="" disabled>
                Select Customer Status
              </option>
              {statusList.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* Stage Field */}
          {!isExactSales && (
            <div>
              <label className="block text-sm font-medium text-gray-700">
                {isGEM ? "GEM Stage" : isServiceSupport ? "Service Stage" : "Stage"}{" "}
                <span className="text-red-500">*</span>
              </label>
              <select
                name="stage"
                value={formData.stage}
                onChange={handleChange}
                disabled={isLoadingCustomer}
                className={`w-full px-4 py-2 border rounded-lg ${isLoadingCustomer ? "bg-gray-100 cursor-not-allowed opacity-60" : ""}`}
                required
              >
                <option value="">
                  {isLoadingCustomer ? "Loading..." : "Select Stage"}
                </option>
                {availableStages.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
              {!isLoadingCustomer && (
                <p className="mt-1 text-xs text-gray-500">
                  Current {isServiceSupport ? "service " : isGEM ? "GEM " : ""}stage:{" "}
                  <strong>{customerCurrentStage}</strong>.
                  {isServiceSupport || isGEM
                    ? " Saved in follow-up history."
                    : " Only forward progression allowed."}
                </p>
              )}
            </div>
          )}

          {/* Multi-Tag Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {isGEM
                ? "GEM Tags (Multiple Selection)"
                : isServiceSupport
                  ? "Service Tags (Multiple Selection)"
                  : isExactSales
                    ? "Follow-up Tags"
                    : "Tags (Multiple Selection)"}
            </label>
            {isExactSales ? (
              <SearchableTagMultiSelect
                options={visibleTagOptions}
                selected={formData.multi_tag}
                isSelected={(tag) =>
                  isFollowupTagSelected(formData.multi_tag, tag)
                }
                isLocked={(tag) =>
                  (newOrderCount >= 3 && tagEquivalenceKey(tag) === "prime") ||
                  (isCurrentOrderTagLocked &&
                    activeOrderTag &&
                    isSameFollowupTag(tag, activeOrderTag))
                }
                onToggle={handleTagChange}
                placeholder="Select follow-up tags..."
              />
            ) : (
              <>
                {activeOrderTag &&
                  (isRunningOrderTag(activeOrderTag) ||
                    isReceivedOrderTag(activeOrderTag) ||
                    isRepeatOrderTag(activeOrderTag)) && (
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-gray-500">Selected:</span>
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 font-medium text-white">
                        {activeOrderTag}
                        {!isCurrentOrderTagLocked && (
                          <button
                            type="button"
                            onClick={() => handleTagChange(activeOrderTag)}
                            className="rounded px-0.5 text-white/90 hover:bg-blue-700 hover:text-white"
                            title={`Remove ${activeOrderTag}`}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    </div>
                  )}
                <div className="flex flex-wrap gap-2">
                  {visibleTagOptions.map((tag) => (
                    <label
                      key={tag}
                      className={`inline-flex items-center px-3 py-2 rounded-md cursor-pointer transition-colors ${
                        isFollowupTagSelected(formData.multi_tag, tag)
                          ? tag === "N/A"
                            ? "bg-gray-500 text-white"
                            : "bg-blue-600 text-white"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={formData.multi_tag.includes(tag)}
                        onChange={() => handleTagChange(tag)}
                        className="hidden"
                      />
                      <span className="text-sm font-medium">{tag}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Select multiple tags.
                </p>
              </>
            )}
          </div>

          {/* Expected Date - shown when Running Order or Repeat Order Running tag is selected (SALES only) */}
          {isExactSales &&
            formData.multi_tag.some(
              (t) => isRunningOrderTag(t) || isRepeatOrderTag(t)
            ) && (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Expected Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="expected_date"
                  value={formData.expected_date}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border rounded-lg"
                  required
                />
              </div>
            )}

          {/* State & Designation - shown when Municipal tag is selected (SALES only) */}
          {isExactSales &&
            formData.multi_tag.some(
              (t) => tagEquivalenceKey(t) === "municipal"
            ) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div ref={stateContainerRef} className="relative">
                  <label className="block text-sm font-medium text-gray-700">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="municipal_state"
                    value={formData.municipal_state}
                    onFocus={() => setStateDropdownOpen(true)}
                    onChange={(e) => {
                      handleChange(e);
                      if (!stateDropdownOpen) setStateDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setStateDropdownOpen(false);
                    }}
                    autoComplete="off"
                    placeholder="Enter or select state"
                    className="w-full px-4 py-2 border rounded-lg"
                    required
                  />
                  {stateDropdownOpen && (
                    <ul className="absolute left-0 right-0 top-full z-40 mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg text-sm">
                      {filteredStates.length === 0 ? (
                        <li className="px-3 py-2 text-xs text-gray-500">
                          No matching state
                        </li>
                      ) : (
                        filteredStates.map((st) => (
                          <li key={st}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  municipal_state: st,
                                }));
                                setStateDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 hover:bg-blue-50 cursor-pointer ${
                                formData.municipal_state === st
                                  ? "bg-blue-50 font-semibold text-blue-700"
                                  : "text-gray-700"
                              }`}
                            >
                              {st}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Designation <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="municipal_designation"
                    value={formData.municipal_designation}
                    onChange={handleChange}
                    placeholder="Enter designation"
                    className="w-full px-4 py-2 border rounded-lg"
                    required
                  />
                </div>
              </div>
            )}

          {/* Next Follow-up Date - Hide when status is Denied or Invalid, stage is Lost or Disqualified / Invalid Lead, OR for SERVICE SUPPORT/GEM */}
          {!isRestrictedRole &&
            formData.status !== "Denied" &&
            formData.status !== "Invalid" &&
            formData.stage !== "Lost" &&
            formData.stage !== "Disqualified / Invalid Lead" && (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Next Follow-up Date (IST)
                </label>
                <input
                  type="datetime-local"
                  name="next_followup_date"
                  value={formData.next_followup_date}
                  onChange={handleChange}
                  min={nextFollowupDateLimits.min}
                  max={nextFollowupDateLimits.max}
                  disabled={isLoadingCustomer}
                  className={`w-full px-4 py-2 border rounded-lg ${isLoadingCustomer ? "bg-gray-100 cursor-not-allowed" : ""}`}
                  required
                />
                <p className="mt-1 text-xs text-red-500">
                  {isLoadingCustomer
                    ? "Loading lead information..."
                    : isFromUpcoming
                      ? "Upcoming lead — you can schedule a follow-up for a maximum of 15 days from now."
                      : formData.stage === "Won (Order Received)"
                        ? "Stage is Won (Order Received) — you can schedule a follow-up for a maximum of 15 days from now."
                        : hasOrder
                          ? "Order exists for this customer — you can schedule a follow-up for a maximum of 15 days from now."
                          : nextFollowupDateLimits.isNewLead
                            ? "This lead is less than 7 days old — you can only schedule a follow-up within the next 48 hours."
                            : "This lead is older than 7 days — you can schedule a follow-up for a maximum of 15 days from now."}
                </p>
              </div>
            )}
        </>
      )}

      {/* Service Next Follow-up Date - Always for SERVICE SUPPORT (regardless of purpose),
          OR for normal roles when Call Status is Contacted and status is Denied */}
      {(isServiceSupport ||
        (!isServiceSupport &&
          !isGEM &&
          formData.call_status === "Contacted" &&
          formData.status === "Denied")) && (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Service Next Follow-up Date (IST) <span className="text-red-500">*</span>
          </label>
          <input
            type="datetime-local"
            name="service_next_followup"
            value={formData.service_next_followup}
            onChange={handleChange}
            min={nextFollowupDateLimits.min}
            max={formatISTDateTime(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000))}
            disabled={isLoadingCustomer}
            className={`w-full px-4 py-2 border rounded-lg ${isLoadingCustomer ? "bg-gray-100 cursor-not-allowed" : ""}`}
            required
          />
          <p className="mt-1 text-xs text-blue-600">
            {isLoadingCustomer
              ? "Loading lead information..."
              : formData.status === "Denied"
              ? "Schedule when to follow up again on this denied lead (maximum 2 months from now)."
              : "Schedule your next service follow-up (maximum 2 months from now)."}
          </p>
        </div>
      )}

      {/* GEM Next Follow-up Date - Only for GEM */}
      {isGEM && (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            GEM Next Follow-up Date (IST)
          </label>
          <input
            type="datetime-local"
            name="gem_next_followup"
            value={formData.gem_next_followup}
            onChange={handleChange}
            min={gemFollowupDateLimits.min}
            max={gemFollowupDateLimits.max}
            disabled={isLoadingCustomer}
            className={`w-full px-4 py-2 border rounded-lg ${isLoadingCustomer ? "bg-gray-100 cursor-not-allowed" : ""}`}
          />
          <p className="mt-1 text-xs text-purple-600">
            {isLoadingCustomer
              ? "Loading lead information..."
              : "Schedule your next GEM follow-up (maximum 15 days from now)."}
          </p>
        </div>
      )}

      {isExactSales &&
        !isLoadingCustomer &&
        (formData.call_status === "Contacted" || alreadyContacted) && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <textarea
              ref={notesTextareaRef}
              name="notes"
              rows={4}
              value={formData.notes}
              onChange={handleNotesChange}
              onKeyDown={handleNotesKeyDown}
              className="w-full px-4 py-2 border rounded-lg"
              required
            />
          </div>
        )}

      <button
        type="submit"
        disabled={isSubmitting}
        className={`w-full py-2 rounded-lg text-white ${
          isSubmitting
            ? "bg-gray-400 cursor-not-allowed"
            : "bg-gray-600 hover:bg-gray-700"
        }`}
      >
        {isSubmitting ? "Submitting..." : "Submit"}
      </button>
    </form>
  );
}
