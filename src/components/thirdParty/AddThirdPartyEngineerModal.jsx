"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";

const initialForm = {
  mobile: "",
  email: "",
  username: "",
  password: "",
  confirmPassword: "",
  address: "",
  state: "",
  remark: "",
};

export default function AddThirdPartyEngineerModal({ open, onClose, onCreated }) {
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormData(initialForm);
    setLoading(false);
  }, [open]);

  if (!open) return null;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.username.trim()) {
      toast.error("Username is required");
      return;
    }
    if (!formData.mobile.trim()) {
      toast.error("Mobile is required");
      return;
    }
    if (!formData.password.trim()) {
      toast.error("Password is required");
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/third-party-engineers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: formData.mobile.trim(),
          email: formData.email.trim(),
          username: formData.username.trim(),
          password: formData.password,
          address: formData.address.trim(),
          state: formData.state.trim(),
          remark: formData.remark.trim(),
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "Failed to create engineer");
      }

      toast.success("Third party engineer created");
      onCreated?.({
        engineer_id: result.engineer_id,
        name: formData.username.trim(),
        state: formData.state.trim(),
      });
    } catch (err) {
      toast.error(err?.message || "Failed to create engineer");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl"
        role="dialog"
        aria-labelledby="add-tp-engineer-title"
      >
        <button
          type="button"
          onClick={() => !loading && onClose?.()}
          className="absolute right-3 top-3 text-slate-400 hover:text-slate-700"
          aria-label="Close"
        >
          ✕
        </button>
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 id="add-tp-engineer-title" className="text-lg font-semibold text-slate-800">
            Add Third Party Engineer
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Create a new engineer and assign from this screen
          </p>
        </div>
        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Mobile *</label>
              <input
                type="tel"
                name="mobile"
                value={formData.mobile}
                onChange={handleInputChange}
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Username *</label>
              <input
                type="text"
                name="username"
                value={formData.username}
                onChange={handleInputChange}
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">State</label>
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleInputChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Password *</label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Confirm password *
              </label>
              <input
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleInputChange}
                className={inputClass}
                required
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">Address</label>
            <textarea
              name="address"
              value={formData.address}
              onChange={handleInputChange}
              rows={2}
              className={inputClass}
            />
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">Remark</label>
            <textarea
              name="remark"
              value={formData.remark}
              onChange={handleInputChange}
              rows={2}
              className={inputClass}
            />
          </div>
          <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onClose?.()}
              disabled={loading}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? "Creating…" : "Create engineer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}