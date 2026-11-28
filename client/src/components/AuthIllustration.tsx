import { BarChart3, Heart, IndianRupee, Megaphone } from "lucide-react";
import { BrandMark } from "./Brand";

/**
 * Left-hand panel for the auth pages: the Virallens "lens" with marketing
 * icons in orbit, and a sample support exchange floating beside it.
 * Purely decorative, so it's hidden from assistive tech.
 */
export function AuthIllustration() {
  const orbiters = [
    { Icon: BarChart3, angle: 0 },
    { Icon: Megaphone, angle: 90 },
    { Icon: IndianRupee, angle: 180 },
    { Icon: Heart, angle: 270 },
  ];

  return (
    <div className="auth-panel relative flex h-full flex-col overflow-hidden px-10 py-9 text-[#f4efe2]" aria-hidden="true">
      {/* soft light and grain */}
      <div className="pointer-events-none absolute -top-40 -left-32 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(231,161,59,0.22),transparent_65%)]" />
      <div className="pointer-events-none absolute -right-40 -bottom-48 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(120,210,195,0.18),transparent_65%)]" />

      <div className="relative flex items-center gap-2">
        <BrandMark className="h-5 w-5 text-[#f4efe2]" />
        <span className="font-serif text-[1.05rem] font-medium tracking-tight">
          Virallens <span className="text-[#9fd8cf]">Assist</span>
        </span>
      </div>

      {/* Illustration */}
      <div className="relative flex flex-1 items-center justify-center">
        <div className="auth-stage relative h-[380px] w-[380px]">
          {/* concentric guide rings */}
          <svg viewBox="0 0 380 380" className="absolute inset-0 h-full w-full">
            <circle cx="190" cy="190" r="178" fill="none" stroke="rgba(244,239,226,0.10)" strokeDasharray="2 7" />
            <circle cx="190" cy="190" r="132" fill="none" stroke="rgba(244,239,226,0.16)" />
            {/* the lens */}
            <circle cx="190" cy="190" r="74" fill="rgba(244,239,226,0.04)" stroke="#f4efe2" strokeWidth="7" />
            <circle className="auth-focal" cx="214" cy="166" r="24" fill="var(--color-marigold)" />
            <circle cx="214" cy="166" r="40" fill="none" stroke="rgba(231,161,59,0.35)" className="auth-ping" />
          </svg>

          {/* icons orbiting on the middle ring */}
          <div className="auth-orbit absolute inset-0">
            {orbiters.map(({ Icon, angle }) => (
              <div
                key={angle}
                className="absolute top-1/2 left-1/2"
                style={{ transform: `rotate(${angle}deg) translate(132px) rotate(-${angle}deg)` }}
              >
                <div className="auth-counter-orbit -mt-5 -ml-5 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-lg backdrop-blur-sm">
                  <Icon className="h-[18px] w-[18px] text-[#f4efe2]" strokeWidth={1.8} />
                </div>
              </div>
            ))}
          </div>

          {/* floating sample conversation */}
          <div className="auth-float absolute -top-6 -right-24 z-10 w-[220px] rounded-2xl rounded-br-md bg-[#e3eeea] px-3.5 py-2.5 text-[13px] leading-snug text-[#1d2422] shadow-xl">
            How much is the Growth plan?
          </div>
          <div className="auth-float-delayed absolute -bottom-4 -left-28 z-10 w-[250px] rounded-2xl rounded-bl-md bg-[#fffdf8] px-4 py-3 text-[#1d2422] shadow-2xl">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#6f7570]">
              <BrandMark className="h-3.5 w-3.5 text-[#1d2422]" /> Virallens Assist
            </div>
            <p className="font-serif text-[14px] leading-snug">
              <strong className="font-semibold">₹60,000/month</strong> — up to three channels, bi-weekly reports and a
              dedicated account manager.
            </p>
          </div>
        </div>
      </div>

      <div className="relative max-w-sm">
        <p className="font-serif text-[1.65rem] leading-snug tracking-tight">
          Answers about your marketing, <em className="text-[#f2c37a]">any time</em>.
        </p>
        <p className="mt-2 text-sm text-[#f4efe2]/65">
          Services, pricing, onboarding and billing — straight from the Virallens playbook.
        </p>
      </div>
    </div>
  );
}
