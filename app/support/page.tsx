
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/app/lib/supabase";
import PageCinematicBackground from "@/app/components/PageCinematicBackground";

const supportTopics = [
  {
    category: "Account and registration",
    question: "How do I create a Freelance Hub SA account?",
    answer:
      "Visit the registration page, select the appropriate account type and complete the required registration information. After registration, complete your profile so other users can understand your services or hiring requirements.",
  },
  {
    category: "Account and registration",
    question: "I cannot log in. What should I do?",
    answer:
      "Check that your email address and password are correct. If necessary, use the available password recovery option. If you still cannot access your account, contact support with your registered email address.",
  },
  {
    category: "Freelancer support",
    question: "How do I find freelance opportunities?",
    answer:
      "Complete your freelancer profile, add relevant skills and portfolio examples, then browse available jobs and submit applications that match your experience.",
  },
  {
    category: "Freelancer support",
    question: "How can I improve my chances of getting hired?",
    answer:
      "Keep your profile professional and up to date. Clearly explain your experience, include relevant portfolio examples, respond professionally and submit applications that address the client's requirements.",
  },
  {
    category: "Client support",
    question: "How do I post a job?",
    answer:
      "Sign in using your client account, navigate to the job posting area and provide a clear description of the work, required skills, budget and expected completion date.",
  },
  {
    category: "Client support",
    question: "How do I review freelancer applications?",
    answer:
      "Open your client dashboard and review the applications associated with your posted jobs. Consider each freelancer's experience, skills, portfolio and proposal before making a decision.",
  },
  {
    category: "Projects and contracts",
    question: "Why should I use a written project agreement?",
    answer:
      "A written agreement helps both parties understand the project scope, responsibilities, deadlines, deliverables and payment arrangements. Keep a copy of the agreed terms.",
  },
  {
    category: "Projects and contracts",
    question: "What should I do if a project has a disagreement?",
    answer:
      "Review the original agreement and relevant project discussions. Communicate professionally and document the issue. Contact support if you need assistance with a platform-related concern.",
  },
  {
    category: "Payments and billing",
    question: "Where can I get help with payment questions?",
    answer:
      "Contact support and provide the relevant transaction or project information. Do not include your banking password, PIN, full card details or other confidential financial credentials.",
  },
  {
    category: "Messaging and notifications",
    question: "I am not receiving notifications. What should I check?",
    answer:
      "Check your account notification settings, email inbox and spam folder. If the problem continues, contact support and explain which notifications you are not receiving.",
  },
  {
    category: "Safety and reporting",
    question: "How do I report suspicious activity?",
    answer:
      "Use the available reporting tools where provided, including community content reporting. For suspicious profiles, job posts or messages, contact support and provide relevant details.",
  },
];

export default function SupportPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [messageText, setMessageText] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const filteredTopics = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return supportTopics;

    return supportTopics.filter((topic) =>
      `${topic.category} ${topic.question} ${topic.answer}`
        .toLowerCase()
        .includes(term)
    );
  }, [search]);

  const submitMessage = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setStatusMessage("");

    if (!name.trim() || !email.trim() || !messageText.trim()) {
      setStatusMessage("Please complete your name, email and message.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setStatusMessage("Please enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.from("contact_messages").insert({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim() || "General Support Enquiry",
        message: messageText.trim(),
      });

      if (error) {
        setStatusMessage(
          "We could not submit your message. Please try again or email our support team."
        );
        return;
      }

      setStatusMessage(
        "Thank you. Your message has been submitted successfully."
      );

      setName("");
      setEmail("");
      setSubject("");
      setMessageText("");
    } catch {
      setStatusMessage(
        "Something went wrong. Please try again or contact us by email."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="container support-page">
      <section className="dark-card support-hero">
        
<PageCinematicBackground
  videos={[
    "/support-videos-optimized/support-customer-assistance.mp4",
    "/support-videos-optimized/support-online-communication.mp4",
    "/support-videos-optimized/support-teamwork.mp4",
  ]}
  label="CUSTOMER SUPPORT • COMMUNICATION • TEAMWORK"
/>


        <p className="dashboard-badge">
          FREELANCE HUB SA | HELP CENTRE
        </p>

        <h1>How can we help you?</h1>

        <p>
          Welcome to the Freelance Hub SA Support Centre. Find answers,
          understand how the platform works or contact our support team for
          assistance.
        </p>

        <div className="support-hero-actions">
          <a href="#help-topics" className="home-primary-btn">
            Explore Help Topics
          </a>

          <a href="#contact-form" className="home-secondary-btn">
            Contact Support
          </a>
        </div>
      </section>

      <section className="support-quick-grid">
        <a href="#account-help" className="dark-card support-quick-card">
          <h2>Account Help</h2>
          <p>Registration, login and profile assistance.</p>
        </a>

        <a href="#freelancer-help" className="dark-card support-quick-card">
          <h2>Freelancer Help</h2>
          <p>Profiles, applications and finding opportunities.</p>
        </a>

        <a href="#client-help" className="dark-card support-quick-card">
          <h2>Client Help</h2>
          <p>Job posting, applications and hiring.</p>
        </a>

        <a href="#payment-help" className="dark-card support-quick-card">
          <h2>Payments and Projects</h2>
          <p>Project agreements and payment enquiries.</p>
        </a>
      </section>

      <section id="help-topics" className="support-help-section">
        <div className="support-section-heading">
          <p className="dashboard-badge">SELF-SERVICE HELP</p>
          <h2>Browse our help centre</h2>
          <p>
            Search for a topic or expand a question to find practical guidance.
          </p>
        </div>

        <input
          className="form-input support-search"
          type="search"
          placeholder="Search help topics..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search help topics"
        />

        {filteredTopics.length === 0 ? (
          <div className="dark-card support-empty">
            <h3>No matching help topics found</h3>
            <p>
              Try another search or send your question to our support team.
            </p>
            <a href="#contact-form" className="home-primary-btn">
              Contact Support
            </a>
          </div>
        ) : (
          <div className="support-faq-list">
            {filteredTopics.map((topic, index) => (
              <details
                className="dark-card support-faq-item"
                key={topic.question}
                id={
                  filteredTopics.findIndex(
                    (item) => item.category === topic.category
                  ) === index
                    ? topic.category === "Account and registration"
                      ? "account-help"
                      : topic.category === "Freelancer support"
                        ? "freelancer-help"
                        : topic.category === "Client support"
                          ? "client-help"
                          : topic.category === "Payments and billing"
                            ? "payment-help"
                            : undefined
                    : undefined
                }
              >
                <summary>
                  <span>
                    <small>{topic.category}</small>
                    <strong>{topic.question}</strong>
                  </span>
                  <span aria-hidden="true">+</span>
                </summary>

                <p>{topic.answer}</p>
              </details>
            ))}
          </div>
        )}
      </section>

      <section
        className="dark-card support-contact-section"
        id="contact-form"
      >
        <p className="dashboard-badge">WE ARE HERE TO HELP</p>
        <h2>Contact our support team</h2>

        <p>
          Cannot find the answer you need? Submit your enquiry below. Please
          provide enough information for our team to understand your request.
        </p>

        <form onSubmit={submitMessage}>
          <label className="form-label" htmlFor="support-name">
            Full name
          </label>
          <input
            id="support-name"
            className="form-input"
            placeholder="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />

          <label className="form-label" htmlFor="support-email">
            Email address
          </label>
          <input
            id="support-email"
            className="form-input"
            type="email"
            placeholder="your@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label className="form-label" htmlFor="support-subject">
            Subject
          </label>
          <input
            id="support-subject"
            className="form-input"
            placeholder="What do you need help with?"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />

          <label className="form-label" htmlFor="support-message">
            Your message
          </label>
          <textarea
            id="support-message"
            className="form-input proposal-textarea"
            placeholder="Explain how we can assist you..."
            value={messageText}
            onChange={(event) => setMessageText(event.target.value)}
            required
            rows={6}
          />

          <button
            type="submit"
            disabled={loading}
            className="primary-action-btn"
          >
            {loading ? "Submitting..." : "Submit Support Request"}
          </button>

          {statusMessage && (
            <p className="upload-message" role="status" aria-live="polite">
              {statusMessage}
            </p>
          )}
        </form>
      </section>

      <section className="support-direct-grid">
        <div className="dark-card">
          <h2>Email Support</h2>
          <p>For general enquiries and assistance.</p>
          <a href="mailto:support@freelancehubsa.co.za">
            support@freelancehubsa.co.za
          </a>
        </div>

        <div className="dark-card">
          <h2>WhatsApp Support</h2>
          <p>Contact our team through WhatsApp.</p>
          <a
            href="https://wa.me/27624494338"
            target="_blank"
            rel="noopener noreferrer"
          >
            Chat on WhatsApp
          </a>
        </div>

        <div className="dark-card">
          <h2>Business Hours</h2>
          <p>Monday – Friday</p>
          <p>08:00 – 17:00 (South African time)</p>
        </div>
      </section>

      <section className="home-cta dark-card">
        <h2>Need safety guidance?</h2>
        <p>
          Learn how to recognise suspicious activity, protect your account and
          maintain professional working relationships.
        </p>
        <Link href="/safety" className="home-primary-btn">
          Visit Safety Centre
        </Link>
      </section>
    </main>
  );
}
