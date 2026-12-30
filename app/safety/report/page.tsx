
"use client";

import { useState } from "react";
import Link from "next/link";

const categories = [
  "Account security",
  "Scam or fraud",
  "Harassment or threatening behaviour",
  "Suspicious user or activity",
  "Payment or financial safety",
  "Privacy or personal information",
  "Other safety concern",
];

export default function SafetyReportPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("");
  const [incidentDate, setIncidentDate] = useState("");
  const [reportedUser, setReportedUser] = useState("");
  const [relevantUrl, setRelevantUrl] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setStatusMessage("");
    setSubmitted(false);

    if (description.trim().length < 20) {
      setStatusMessage(
        "Please provide at least 20 characters describing your concern."
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/safety/report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          category,
          incidentDate,
          reportedUser,
          relevantUrl,
          description,
          website,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            "We could not submit your report. Please try again."
        );
      }

      setSubmitted(true);
      setStatusMessage(
        "Your safety report has been submitted successfully. Our Safety team will review your report."
      );

      setName("");
      setEmail("");
      setCategory("");
      setIncidentDate("");
      setReportedUser("");
      setRelevantUrl("");
      setDescription("");
      setWebsite("");
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="safety-report-page">
      <div className="safety-report-container">

        {/* Back navigation */}
        <Link href="/safety" className="safety-report-back">
          ← Back to Safety Centre
        </Link>

        {/* Page heading */}
        <header className="safety-report-header">
          <span>FREELANCE HUB SA</span>

          <h1>Report a Safety Concern</h1>

          <p>
            Use this form to report suspicious activity, scams, harassment,
            account security concerns, or other safety-related incidents.
            Reports are sent directly to our dedicated Safety team.
          </p>
        </header>

        {/* Information notice */}
        <section className="safety-report-notice dark-card">
          <h2>Your report matters</h2>

          <p>
            Please provide accurate information and as much relevant detail as
            possible. Do not include passwords, banking PINs, or other secret
            authentication details.
          </p>
        </section>

        {/* Safety reporting form */}
        <form
          onSubmit={handleSubmit}
          className="dark-card safety-report-form"
        >
          {/* Full name */}
          <div className="safety-report-field">
            <label htmlFor="name" className="form-label">
              Full name *
            </label>

            <input
              id="name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="form-input"
              placeholder="Enter your full name"
            />
          </div>

          {/* Email */}
          <div className="safety-report-field">
            <label htmlFor="email" className="form-label">
              Email address *
            </label>

            <input
              id="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="form-input"
              placeholder="Enter your email address"
            />
          </div>

          {/* Category */}
          <div className="safety-report-field">
            <label htmlFor="category" className="form-label">
              Type of safety concern *
            </label>

            <select
              id="category"
              required
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="form-input"
            >
              <option value="">Select a category</option>

              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {/* Incident date */}
          <div className="safety-report-field">
            <label htmlFor="incidentDate" className="form-label">
              Date of incident
            </label>

            <input
              id="incidentDate"
              type="date"
              value={incidentDate}
              onChange={(event) => setIncidentDate(event.target.value)}
              className="form-input"
            />
          </div>

          {/* Reported user */}
          <div className="safety-report-field">
            <label htmlFor="reportedUser" className="form-label">
              Username or account involved
            </label>

            <input
              id="reportedUser"
              type="text"
              maxLength={200}
              value={reportedUser}
              onChange={(event) => setReportedUser(event.target.value)}
              className="form-input"
              placeholder="Enter the username or account, if applicable"
            />
          </div>

          {/* Relevant URL */}
          <div className="safety-report-field">
            <label htmlFor="relevantUrl" className="form-label">
              Relevant page or profile URL
            </label>

            <input
              id="relevantUrl"
              type="url"
              maxLength={1000}
              value={relevantUrl}
              onChange={(event) => setRelevantUrl(event.target.value)}
              className="form-input"
              placeholder="https://..."
            />
          </div>

          {/* Description */}
          <div className="safety-report-field">
            <label htmlFor="description" className="form-label">
              Describe your concern *
            </label>

            <textarea
              id="description"
              required
              minLength={20}
              maxLength={10000}
              rows={7}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="form-input proposal-textarea"
              placeholder="Explain what happened, who was involved, and any other relevant details..."
            />

            <small>
              Minimum 20 characters. Maximum 10,000 characters.
            </small>
          </div>

          {/* Hidden anti-spam honeypot */}
          <div
            className="safety-report-honeypot"
            aria-hidden="true"
          >
            <label htmlFor="website">Website</label>

            <input
              id="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>

          {/* Submission feedback */}
          {statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className={`safety-report-status ${
                submitted ? "success" : "error"
              }`}
            >
              {statusMessage}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="primary-action-btn safety-report-submit"
          >
            {loading
              ? "Submitting report..."
              : "Submit Safety Report"}
          </button>

          {/* Security contact */}
          <p className="safety-report-email">
            Reports are sent to{" "}
            <a href="mailto:security@freelancehubsa.co.za">
              security@freelancehubsa.co.za
            </a>
          </p>
        </form>
      </div>
    </main>
  );
}
