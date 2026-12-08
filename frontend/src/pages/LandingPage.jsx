import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, CheckCircle2, Lock, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function LandingPage() {
  const { user } = useAuth();
  const [counts, setCounts] = useState({ total: null, lost: null, found: null, returned: null });

  useEffect(() => {
    api
      .get("/items")
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setCounts({
            total: data.length,
            lost: data.filter((i) => i.report_type === "lost").length,
            found: data.filter((i) => i.report_type === "found").length,
            returned: data.filter((i) => i.status === "returned").length,
          });
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      {/* Top Navbar */}
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#635BFF] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">RecoverAI</span>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[#64748B] md:flex">
            <a href="#how-it-works" className="hover:text-[#111827]">How It Works</a>
            <a href="#verification" className="hover:text-[#111827]">Zero-Leakage Verification</a>
            <Link to="/discover" className="hover:text-[#111827]">Explore Items</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
              >
                Open Workspace <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-[#64748B] hover:text-[#111827]"
                >
                  Sign In
                </Link>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
                >
                  Open Workspace <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#64748B] shadow-2xs">
              <Bot className="h-3.5 w-3.5 text-[#635BFF]" />
              <span>Multi-Agent Autonomous Recovery Workflow</span>
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Lost something? Let&apos;s bring it home.
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#64748B] sm:text-base">
              An intelligent recovery platform that connects lost belongings with the people searching for them—using multimodal visual &amp; semantic matching, zero-leakage ownership verification, and OTP-audited physical handovers.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#5249F5]"
              >
                Report Lost Item <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/discover"
                className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-5 py-3 text-xs font-semibold text-[#111827] shadow-2xs transition hover:bg-slate-50"
              >
                Explore Found Items
              </Link>
            </div>

            {counts.total !== null && (
              <div className="mt-9 grid grid-cols-3 gap-4 border-t border-[#E5E7EB] pt-6">
                <div>
                  <div className="text-xl font-bold text-[#111827]">{counts.lost}</div>
                  <div className="text-xs text-[#64748B]">Lost Reports</div>
                </div>
                <div>
                  <div className="text-xl font-bold text-[#111827]">{counts.found}</div>
                  <div className="text-xs text-[#64748B]">Found Items</div>
                </div>
                <div>
                  <div className="text-xl font-bold text-[#16A34A]">{counts.returned}</div>
                  <div className="text-xs text-[#64748B]">Recovered</div>
                </div>
              </div>
            )}
          </div>

          {/* Hero Visual Composition */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                  <Sparkles className="h-4 w-4 text-[#635BFF]" />
                  <span>Autonomous Matching &amp; Verification Pipeline</span>
                </div>
                <span className="rounded-full bg-[#16A34A]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A]">
                  Live Workflow
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                  <span className="rounded bg-[#DC2626]/10 px-2 py-0.5 text-[10px] font-semibold text-[#DC2626]">
                    LOST REPORT
                  </span>
                  <div className="mt-2 text-sm font-semibold text-[#111827]">Black Rucksack</div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5" /> Near Ticket Counter
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                  <span className="rounded bg-[#16A34A]/10 px-2 py-0.5 text-[10px] font-semibold text-[#16A34A]">
                    FOUND ITEM
                  </span>
                  <div className="mt-2 text-sm font-semibold text-[#111827]">Navy Canvas Backpack</div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5" /> Main Concourse
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111827]">Multimodal Signal Fusion</span>
                  <span className="font-semibold text-[#635BFF]">Dynamic Weighting</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#64748B] sm:grid-cols-4">
                  <div className="rounded-lg bg-[#F8FAFC] p-2">Visual Descriptor</div>
                  <div className="rounded-lg bg-[#F8FAFC] p-2">Semantic Text</div>
                  <div className="rounded-lg bg-[#F8FAFC] p-2">Zone Proximity</div>
                  <div className="rounded-lg bg-[#F8FAFC] p-2">Time Decay</div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-[#111827]">
                  <Lock className="h-3.5 w-3.5 text-[#F59E0B]" />
                  <span>Zero-Leakage Challenge → 6-Digit OTP Handover</span>
                </div>
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-[#E5E7EB] bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-xl font-bold tracking-tight text-[#111827]">How RecoverAI Works</h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Four specialized agents coordinate discovery, verification, notification, and physical recovery.
          </p>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "1. Report Analysis",
                desc: "Extracts attributes from photos, infers missing categories, scores completeness, and builds multimodal vectors.",
                icon: Sparkles,
              },
              {
                title: "2. Multimodal Matching",
                desc: "Fuses visual, semantic text, location zone adjacency, and time decay with dynamic weight renormalization.",
                icon: Bot,
              },
              {
                title: "3. Zero-Leakage Check",
                desc: "Generates non-leaking challenge questions from vaulted details so only the true owner can verify.",
                icon: ShieldCheck,
              },
              {
                title: "4. OTP Handover",
                desc: "Unlocks private chat, schedules a safe pickup spot, verifies a 6-digit OTP, and signs an audit receipt.",
                icon: CheckCircle2,
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#635BFF]/10 text-[#635BFF]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-[#111827]">{step.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="verification" className="border-t border-[#E5E7EB] bg-[#F8FAFC] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#64748B] sm:px-6">
          <span className="font-semibold text-[#111827]">RecoverAI — Autonomous Lost &amp; Found Platform</span>
          <span>Multimodal Matching · Zero-Leakage Verification · Cryptographic OTP Handover</span>
        </div>
      </footer>
    </div>
  );
}
