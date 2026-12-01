"use client";

import { useRef } from "react";
import { Eye, Trash2, Upload } from "lucide-react";
import {
  BID_DOCUMENT_ACCEPT,
  BID_DOCUMENT_MAX_FILE_SIZE_MB,
  openBidDocumentUrl,
} from "@/lib/bidDocuments";

/**
 * Multiple bid document upload (append on each pick). Optional list of already-saved docs (edit).
 */
export default function GemBidDocumentUploadField({
  pendingFiles = [],
  onPendingFilesChange,
  existingDocuments = [],
  onRemoveExisting,
  className = "",
  prominent = false,
  bare = false,
}) {
  const inputRef = useRef(null);

  const handleFilePick = (e) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length && onPendingFilesChange) {
      onPendingFilesChange([...(pendingFiles || []), ...picked]);
    }
    e.target.value = "";
  };

  const removePending = (index) => {
    onPendingFilesChange?.(pendingFiles.filter((_, i) => i !== index));
  };

  const shell = prominent
    ? "rounded-xl border-2 border-violet-300 bg-violet-50/80 p-4 sm:p-5"
    : "";

  return (
    <div className={`${shell} ${className}`.trim()}>
      {!bare && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-gray-900">Bid documents</p>
            <p className="text-xs text-gray-600">
              PDF, DOC, DOCX, JPG, PNG · max {BID_DOCUMENT_MAX_FILE_SIZE_MB}MB each · multiple files allowed
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700"
          >
            <Upload className="h-4 w-4" />
            Upload documents
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        name="bid_document"
        onChange={handleFilePick}
        accept={BID_DOCUMENT_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />

      {existingDocuments.length > 0 ? (
        <ul className="mb-3 space-y-1">
          {existingDocuments.map((doc) => (
            <li
              key={doc.url}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
            >
              <span className="truncate" title={doc.name}>
                {doc.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openBidDocumentUrl(doc.url)}
                  className="rounded-lg p-2 text-blue-600 transition-colors hover:bg-blue-50"
                  title="View"
                >
                  <Eye className="h-4 w-4" />
                </button>
                {onRemoveExisting ? (
                  <button
                    type="button"
                    onClick={() => onRemoveExisting(doc.url)}
                    className="rounded-lg p-2 text-red-600 transition-colors hover:bg-red-50"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {onRemoveExisting ? (
        <p className="mb-2 text-xs text-gray-500">Saved files stay unless you remove them.</p>
      ) : null}

      {pendingFiles.length > 0 ? (
        <ul className="space-y-1">
          {pendingFiles.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${index}`}
              className="flex items-center justify-between rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
            >
              <span className="truncate">
                {onRemoveExisting ? "New: " : ""}
                {file.name}
              </span>
              <button
                type="button"
                onClick={() => removePending(index)}
                className="rounded p-1 text-red-600 hover:bg-red-50"
                title="Remove"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : bare ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 text-sm text-slate-500 transition hover:border-amber-300 hover:bg-amber-50/50 hover:text-amber-600"
        >
          <Upload className="h-5 w-5" />
          <span>
            Drag & drop files here or <span className="font-semibold underline">Click to upload</span>
          </span>
        </button>
      ) : (
        <p className="text-sm text-gray-500">No files selected yet — click Upload documents.</p>
      )}

      {bare && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-amber-200 transition hover:from-amber-500 hover:to-amber-600"
          >
            <Upload className="h-4 w-4" />
            Upload Documents
          </button>
        </div>
      )}
    </div>
  );
}