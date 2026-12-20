
import Link from "next/link";
import PageCinematicBackground from "@/app/components/PageCinematicBackground";

const safetyTopics = [
  {
    title: "Protect your account",
    intro: "Keep your Freelance Hub SA account and personal information secure.",
    points: [
      "Use a strong, unique password that you do not share with anyone.",
      "Never share your password, login codes or one-time PINs.",
      "Be cautious of messages asking you to log in through unfamiliar links.",
      "Log out when using a shared or public computer.",
      "Contact support if you notice activity you do not recognise.",
    ],
  },
  {
    title: "Recognising scams and suspicious activity",
    intro: "Be careful when someone makes an offer that seems too good to be true.",
    points: [
      "Be cautious of clients requesting upfront payments from freelancers to secure a job.",
      "Watch out for fake payment confirmations and requests for banking credentials.",
      "Do not pay registration, release or administrative fees to unknown individuals.",
      "Avoid suspicious attachments and links sent by other users.",
      "Be cautious of users who pressure you to make decisions immediately.",
    ],
  },
  {
    title: "Safe communication",
    intro: "Keep project communication professional and retain important records.",
    points: [
      "Use platform messaging where available to maintain a record of discussions.",
      "Confirm project requirements, deadlines and deliverables in writing.",
      "Do not share sensitive identity documents or banking information unnecessarily.",
      "Never share account passwords or verification codes with another user.",
      "Be cautious when someone immediately tries to move communication elsewhere.",
    ],
  },
  {
    title: "Safe hiring and working relationships",
    intro: "Establish clear expectations before starting a project.",
    points: [
      "Review a freelancer's profile, portfolio and relevant experience.",
      "Clients should explain the project scope and expected deliverables.",
      "Freelancers should clarify the budget, deadlines and responsibilities.",
      "Agree on milestones and payment arrangements before work begins.",
      "Keep copies of contracts, approvals and important project discussions.",
    ],
  },
  {
    title: "Payments and financial safety",
    intro: "Understand payment arrangements before committing to a project.",
    points: [
      "Confirm the agreed price, payment schedule and payment method in writing.",
      "Never rely only on a screenshot as proof that a payment has cleared.",
      "Verify payments through your own bank or payment provider.",
      "Do not share your banking passwords, PINs or card security codes.",
      "Do not assume that Freelance Hub SA holds funds or guarantees payment unless a specific service explicitly confirms this.",
    ],
  },
  {
    title: "Reporting suspicious users or content",
    intro: "Help us maintain a professional and responsible marketplace.",
    points: [
      "Use the available reporting option on community content when appropriate.",
      "For suspicious job posts, profiles or messages, contact our support team.",
      "Include the user's name, relevant links and a description of the incident.",
      "Keep screenshots or other relevant evidence where safe and appropriate.",
      "Do not confront or threaten a user you suspect of fraudulent activity.",
    ],
  },
];

export default function SafetyPage() {
  return (
    <main className="safety-page">
      <section className="safety-hero dark-card">
        
<PageCinematicBackground
  videos={[
    "/safety-videos-optimized/safety-account-protection.mp4",
    "/safety-videos-optimized/safety-cybersecurity.mp4",
    "/safety-videos-optimized/safety-online-communication.mp4",
  ]}
  label="ACCOUNT PROTECTION • CYBERSECURITY • ONLINE SAFETY"
/>


        <p className="dashboard-badge">
          FREELANCE HUB SA | TRUST & SAFETY
        </p>

        <h1>Your safety matters. Work with confidence.</h1>

        <p>
          Whether you are hiring talent or offering professional services,
          understanding how to work safely is essential. Our Safety Centre
          provides practical guidance to help clients and freelancers make
          informed decisions and protect themselves.
        </p>

        <div className="safety-hero-actions">
          <Link href="/support#contact-form" className="home-primary-btn">
            Report a Concern
          </Link>

          <Link href="/faq" className="home-secondary-btn">
            Browse FAQs
          </Link>
        </div>
      </section>

      <section className="safety-intro">
        <h2>Building a safer freelance community</h2>
        <p>
          A safe marketplace depends on responsible behaviour from everyone.
          Always take time to review opportunities, confirm agreements and
          protect your personal information.
        </p>
      </section>

      <section className="safety-grid">
        <div className="dark-card safety-card">
          <h2>Account Security</h2>
          <p>
            Protect your login details and personal information. Never share
            passwords or verification codes.
          </p>
        </div>

        <div className="dark-card safety-card">
          <h2>Responsible Hiring</h2>
          <p>
            Review profiles, portfolios, experience and project requirements
            before making hiring decisions.
          </p>
        </div>

        <div className="dark-card safety-card">
          <h2>Clear Agreements</h2>
          <p>
            Document project scope, deadlines, responsibilities, milestones
            and payment arrangements.
          </p>
        </div>

        <div className="dark-card safety-card">
          <h2>Reporting Concerns</h2>
          <p>
            Help protect the community by reporting suspicious behaviour and
            inappropriate content.
          </p>
        </div>
      </section>

      <section className="safety-guides">
        <div className="safety-section-heading">
          <p className="dashboard-badge">SAFETY RESOURCES</p>
          <h2>Practical safety guides</h2>
          <p>
            Select a topic below to learn how to protect yourself when using
            Freelance Hub SA.
          </p>
        </div>

        <div className="safety-guide-list">
          {safetyTopics.map((topic) => (
            <details className="dark-card safety-guide" key={topic.title}>
              <summary>
                <span>{topic.title}</span>
                <span aria-hidden="true">＋</span>
              </summary>

              <p>{topic.intro}</p>

              <ul>
                {topic.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className="safety-warning dark-card">
        <h2>Important safety reminder</h2>
        <p>
          Freelance Hub SA encourages responsible platform usage, but users
          should independently verify the identity, credentials and payment
          arrangements of people they work with. Never share confidential
          information or make financial commitments you do not understand.
        </p>
      </section>

      <section className="home-cta dark-card">
        <h2>Need help with a safety concern?</h2>
        <p>
          If you encounter suspicious activity, inappropriate behaviour or
          something that makes you uncomfortable, contact our support team.
        </p>

        <Link href="/support#contact-form" className="home-primary-btn">
          Contact Safety Support
        </Link>
      </section>
    </main>
  );
}
