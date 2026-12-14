"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, Clock3, CreditCard, Gift, Headphones, Menu, ShieldCheck, Smartphone, Zap } from "lucide-react";

type Service = "airtime" | "data" | "electricity" | "vouchers";

const services: { id: Service; label: string; description: string; icon: typeof Smartphone }[] = [
  { id: "airtime", label: "Airtime", description: "Top up any time", icon: Smartphone },
  { id: "data", label: "Data", description: "Stay connected", icon: Zap },
  { id: "electricity", label: "Electricity", description: "Power your home", icon: CreditCard },
  { id: "vouchers", label: "Vouchers", description: "Digital essentials", icon: Gift },
];

const networks = ["MTN", "Vodacom", "Cell C", "Telkom"];

export default function HomePage() {
  const [service, setService] = useState<Service>("airtime");
  const [network, setNetwork] = useState("MTN");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("20");
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const recipientLabel = service === "electricity" ? "Meter number" : service === "vouchers" ? "Email address (optional)" : "Mobile number";
  const amountNumber = useMemo(() => Number(amount), [amount]);

  function continueToCheckout() {
    setNotice("");
    if (service !== "vouchers" && !recipient.trim()) {
      setNotice(service === "electricity" ? "Enter your meter number to continue." : "Enter the recipient's mobile number to continue.");
      return;
    }
    if (!Number.isFinite(amountNumber) || amountNumber < 2 || amountNumber > 1000) {
      setNotice("Enter an amount between R2 and R1,000.");
      return;
    }
    setNotice("Your order details are ready. Secure checkout and live provider fulfilment will be enabled in the next integration phase.");
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 lg:px-8">
          <a href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><Zap size={20} fill="currentColor" /></span>
            topmeup<span className="text-blue-600">.</span>
          </a>
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a className="hover:text-blue-600" href="#services">Services</a>
            <a className="hover:text-blue-600" href="#how-it-works">How it works</a>
            <a className="hover:text-blue-600" href="#help">Help</a>
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <a href="#account" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign in</a>
            <a href="#topup" className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700">Get started</a>
          </div>
          <button aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)} className="rounded-lg p-2 text-slate-700 md:hidden"><Menu size={22} /></button>
        </div>
        {menuOpen && <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-5 py-4 text-sm font-medium md:hidden"><a href="#services" onClick={() => setMenuOpen(false)}>Services</a><a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a><a href="#help" onClick={() => setMenuOpen(false)}>Help</a><a href="#topup" onClick={() => setMenuOpen(false)}>Get started</a></div>}
      </header>

      <section className="relative overflow-hidden bg-white">
        <div className="pointer-events-none absolute -right-32 -top-36 h-96 w-96 rounded-full bg-blue-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 bottom-0 h-80 w-80 rounded-full bg-emerald-100/50 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:py-24 lg:grid-cols-[1.05fr_.95fr] lg:px-8">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> SIMPLE, SECURE TOP-UPS</div>
            <h1 className="max-w-xl text-4xl font-extrabold leading-[1.12] tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">A little top-up.<br /><span className="text-blue-600">A lot less hassle.</span></h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-600 sm:text-lg">Airtime, data, electricity and digital vouchers — sorted in a few simple steps.</p>
            <div className="mt-8 flex flex-wrap items-center gap-5 text-sm text-slate-600"><span className="flex items-center gap-2"><ShieldCheck size={17} className="text-emerald-600" /> Secure payments</span><span className="flex items-center gap-2"><Clock3 size={17} className="text-blue-600" /> Simple checkout</span></div>
          </div>

          <div id="topup" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/70 sm:p-7">
            <div className="mb-6 flex items-start justify-between"><div><p className="text-sm font-semibold text-blue-600">QUICK TOP-UP</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">What do you need?</h2></div><span className="rounded-xl bg-blue-50 p-3 text-blue-600"><Zap size={22} /></span></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {services.map((item) => { const Icon = item.icon; const active = service === item.id; return <button key={item.id} onClick={() => { setService(item.id); setNotice(""); }} className={`rounded-2xl border p-3 text-left transition ${active ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50"}`}><Icon size={20} className={active ? "text-blue-600" : "text-slate-500"} /><span className="mt-3 block text-sm font-bold text-slate-900">{item.label}</span><span className="mt-0.5 block text-[11px] text-slate-500">{item.description}</span></button>; })}
            </div>
            <div className="mt-6 space-y-4">
              {service !== "vouchers" && <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">{recipientLabel}</span><input value={recipient} onChange={(e) => setRecipient(e.target.value)} inputMode={service === "electricity" ? "numeric" : "tel"} placeholder={service === "electricity" ? "Enter meter number" : "e.g. 082 123 4567"} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>}
              {service !== "vouchers" && <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Network / provider</span><div className="relative"><select value={network} onChange={(e) => setNetwork(e.target.value)} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50">{networks.map((n) => <option key={n}>{n}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>}
              <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Amount (ZAR)</span><div className="relative"><span className="absolute left-4 top-3 text-slate-500">R</span><input type="number" min="2" max="1000" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></div></label>
              <button onClick={continueToCheckout} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700">Continue <ArrowRight size={17} /></button>
              {notice && <p role="status" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-800">{notice}</p>}
              <p className="text-center text-xs text-slate-400">No account needed to get started.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="mx-auto max-w-6xl px-5 py-16 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-wider text-blue-600">Everything in one place</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">The essentials, made easy.</h2></div><p className="max-w-sm text-sm leading-6 text-slate-500">Choose what you need and follow a clear, simple checkout.</p></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(({ id, label, description, icon: Icon }) => <button key={id} onClick={() => { setService(id); document.getElementById("topup")?.scrollIntoView({ behavior: "smooth" }); }} className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-slate-200/60"><span className="inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white"><Icon size={22} /></span><h3 className="mt-4 font-bold text-slate-900">{label}</h3><p className="mt-1 text-sm text-slate-500">{description}</p><span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-blue-600">Choose service <ArrowRight size={15} /></span></button>)}
        </div>
      </section>

      <section id="how-it-works" className="border-y border-slate-100 bg-white py-16">
        <div className="mx-auto max-w-6xl px-5 lg:px-8"><div className="mx-auto max-w-xl text-center"><p className="text-sm font-bold uppercase tracking-wider text-blue-600">How it works</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">Three steps. That's it.</h2></div><div className="mt-10 grid gap-8 md:grid-cols-3">{[{n:"01",t:"Choose a service",d:"Select airtime, data, electricity or a voucher."},{n:"02",t:"Add your details",d:"Enter the recipient or meter details and amount."},{n:"03",t:"Pay securely",d:"Review your order and complete checkout."}].map((step) => <div key={step.n} className="text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-sm font-extrabold text-blue-700">{step.n}</span><h3 className="mt-4 font-bold text-slate-900">{step.t}</h3><p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">{step.d}</p></div>)}</div></div>
      </section>

      <section id="help" className="mx-auto max-w-6xl px-5 py-14 lg:px-8"><div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-slate-900 p-7 text-white sm:flex-row sm:items-center sm:p-10"><div><div className="flex items-center gap-2 text-blue-300"><Headphones size={18} /><span className="text-sm font-bold">NEED A HAND?</span></div><h2 className="mt-2 text-2xl font-bold">We're here to help.</h2><p className="mt-2 max-w-lg text-sm leading-6 text-slate-300">Questions about a top-up? Our support team will be ready to assist.</p></div><a href="mailto:support@topmeup.co.za" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 transition hover:bg-blue-50">Contact support</a></div></section>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between lg:px-8"><span className="font-bold text-slate-800">topmeup<span className="text-blue-600">.</span></span><span>Simple top-ups, without the hassle.</span><span>© {new Date().getFullYear()} Topmeup. All rights reserved.</span></div></footer>
    </main>
  );
}
