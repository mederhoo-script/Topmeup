"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Clock3,
  CreditCard,
  Gift,
  Headphones,
  LoaderCircle,
  Menu,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";

type Service = "airtime" | "data" | "electricity" | "vouchers";
type DataProduct = {
  product_id: number;
  network: string;
  network_name?: string;
  description: string;
  groupname?: string;
  amount: number | string;
  sellvalue: number | string;
};
type VoucherProduct = {
  product_id: number;
  voucher_type: string;
  slug?: string;
  default_amount?: number;
  available_amounts: number[];
  logo_url?: string | null;
};
type Catalogue = { data: DataProduct[]; vouchers: VoucherProduct[] };
type CheckoutResponse = { reference?: string; authorizationUrl?: string; error?: string };

const services: { id: Service; label: string; description: string; icon: typeof Smartphone }[] = [
  { id: "airtime", label: "Airtime", description: "Top up any time", icon: Smartphone },
  { id: "data", label: "Data", description: "Stay connected", icon: Zap },
  { id: "electricity", label: "Electricity", description: "Power your home", icon: CreditCard },
  { id: "vouchers", label: "Vouchers", description: "Digital essentials", icon: Gift },
];
const airtimeNetworks = [
  { value: "mtn", label: "MTN" },
  { value: "vodacom", label: "Vodacom" },
  { value: "cellc", label: "Cell C" },
  { value: "telkom", label: "Telkom" },
  { value: "heita", label: "Heita" },
];

function normaliseNetwork(value: string) {
  return value.trim().toLowerCase().replace(/^(pd-|p-)/, "").replace(/cell-c|cell c/g, "cellc");
}
function money(value: number | string) {
  return Number(value).toLocaleString("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 2 });
}

export default function HomePage() {
  const [service, setService] = useState<Service>("airtime");
  const [network, setNetwork] = useState("mtn");
  const [recipient, setRecipient] = useState("");
  const [meterNumber, setMeterNumber] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("20");
  const [dataProductId, setDataProductId] = useState("");
  const [voucherProductId, setVoucherProductId] = useState("");
  const [catalogue, setCatalogue] = useState<Catalogue>({ data: [], vouchers: [] });
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/catalog", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as Catalogue & { error?: string };
        if (!response.ok) throw new Error(payload.error || "The live catalogue is unavailable.");
        return payload;
      })
      .then((payload) => {
        if (active) setCatalogue({
          data: Array.isArray(payload.data) ? payload.data : [],
          vouchers: Array.isArray(payload.vouchers) ? payload.vouchers : [],
        });
      })
      .catch((error: unknown) => {
        if (active) setCatalogueError(error instanceof Error ? error.message : "Unable to load products.");
      })
      .finally(() => {
        if (active) setCatalogueLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const dataNetworks = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of catalogue.data) {
      const key = normaliseNetwork(product.network);
      if (key && !map.has(key)) map.set(key, product.network_name || product.network);
    }
    return [...map.entries()];
  }, [catalogue.data]);

  const filteredDataProducts = useMemo(
    () => catalogue.data.filter((item) => normaliseNetwork(item.network) === normaliseNetwork(network)),
    [catalogue.data, network],
  );
  const selectedDataProduct = useMemo(
    () => filteredDataProducts.find((item) => String(item.product_id) === dataProductId),
    [filteredDataProducts, dataProductId],
  );
  const selectedVoucher = useMemo(
    () => catalogue.vouchers.find((item) => String(item.product_id) === voucherProductId),
    [catalogue.vouchers, voucherProductId],
  );

  function chooseService(next: Service) {
    setService(next);
    setNotice("");
    idempotencyKey.current = null;
    if (next === "data" && dataNetworks.length && !dataNetworks.some(([code]) => code === normaliseNetwork(network))) {
      setNetwork(dataNetworks[0][0]);
    }
  }

  async function continueToCheckout() {
    setNotice("");
    if (!email.trim()) {
      setNotice("Enter your email address to receive your payment receipt.");
      return;
    }

    const parsedAmount = Number(amount);
    if (service === "data" && !selectedDataProduct) {
      setNotice("Choose an available data bundle from the live catalogue.");
      return;
    }
    if (service === "vouchers" && !selectedVoucher) {
      setNotice("Choose a voucher product.");
      return;
    }
    if (service === "electricity" && (!meterNumber.trim() || !recipient.trim())) {
      setNotice("Enter your meter number and mobile number.");
      return;
    }
    if ((service === "airtime" || service === "data") && !recipient.trim()) {
      setNotice("Enter the mobile number that should receive the top-up.");
      return;
    }
    if (service !== "data" && (!Number.isInteger(parsedAmount) || parsedAmount < (service === "electricity" ? 11 : 2) || parsedAmount > 1000)) {
      setNotice(service === "electricity" ? "Enter an amount between R11 and R1,000." : "Enter a whole-rand amount between R2 and R1,000.");
      return;
    }

    const finalAmount = service === "data"
      ? Number(selectedDataProduct?.sellvalue ?? selectedDataProduct?.amount)
      : parsedAmount;
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      setNotice("Choose a valid amount.");
      return;
    }
    if (service === "vouchers" && !selectedVoucher?.available_amounts.includes(finalAmount)) {
      setNotice("Choose one of the available voucher amounts.");
      return;
    }

    setBusy(true);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: service === "vouchers" ? "voucher" : service,
          email: email.trim(),
          recipient: service === "vouchers" ? "" : recipient.trim(),
          meterNumber: service === "electricity" ? meterNumber.trim() : undefined,
          network: service === "airtime" || service === "data" ? network : undefined,
          amount: finalAmount,
          productId: service === "data"
            ? selectedDataProduct?.product_id
            : service === "vouchers"
              ? selectedVoucher?.product_id
              : undefined,
          idempotencyKey: idempotencyKey.current,
        }),
      });
      const payload = (await response.json()) as CheckoutResponse;
      if (!response.ok || !payload.authorizationUrl) {
        throw new Error(payload.error || "Unable to start secure checkout.");
      }
      window.location.assign(payload.authorizationUrl);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to start checkout. Please try again.");
    } finally {
      setBusy(false);
    }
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
          <a href="#topup" className="hidden rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700 md:inline-flex">Get started</a>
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
            <div className="mt-8 flex flex-wrap items-center gap-5 text-sm text-slate-600"><span className="flex items-center gap-2"><ShieldCheck size={17} className="text-emerald-600" /> Secure payments</span><span className="flex items-center gap-2"><Clock3 size={17} className="text-blue-600" /> Order status updates</span></div>
          </div>

          <div id="topup" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/70 sm:p-7">
            <div className="mb-6 flex items-start justify-between"><div><p className="text-sm font-semibold text-blue-600">QUICK TOP-UP</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">What do you need?</h2></div><span className="rounded-xl bg-blue-50 p-3 text-blue-600"><Zap size={22} /></span></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {services.map((item) => { const Icon = item.icon; const active = service === item.id; return <button key={item.id} type="button" onClick={() => chooseService(item.id)} className={`rounded-2xl border p-3 text-left transition ${active ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50"}`}><Icon size={20} className={active ? "text-blue-600" : "text-slate-500"} /><span className="mt-3 block text-sm font-bold text-slate-900">{item.label}</span><span className="mt-0.5 block text-[11px] text-slate-500">{item.description}</span></button>; })}
            </div>

            <div className="mt-6 space-y-4">
              {service === "airtime" && <>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Mobile network</span><div className="relative"><select value={network} onChange={(e) => setNetwork(e.target.value)} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50">{airtimeNetworks.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Recipient mobile number</span><input value={recipient} onChange={(e) => setRecipient(e.target.value)} inputMode="tel" placeholder="e.g. 082 123 4567" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Amount (ZAR)</span><div className="relative"><span className="absolute left-4 top-3 text-slate-500">R</span><input type="number" min="2" max="999" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></div></label>
              </>}

              {service === "data" && <>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Network</span><div className="relative"><select value={network} onChange={(e) => { setNetwork(e.target.value); setDataProductId(""); }} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50">{dataNetworks.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Available data bundle</span><div className="relative"><select value={dataProductId} onChange={(e) => { setDataProductId(e.target.value); const product = filteredDataProducts.find((item) => String(item.product_id) === e.target.value); if (product) setAmount(String(product.sellvalue ?? product.amount)); }} disabled={catalogueLoading || filteredDataProducts.length === 0} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-50"><option value="">{catalogueLoading ? "Loading bundles…" : "Choose a bundle"}</option>{filteredDataProducts.map((item) => <option key={item.product_id} value={item.product_id}>{item.description} · {money(item.sellvalue ?? item.amount)}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Recipient mobile number</span><input value={recipient} onChange={(e) => setRecipient(e.target.value)} inputMode="tel" placeholder="e.g. 082 123 4567" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>
                {selectedDataProduct && <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">Bundle total: {money(selectedDataProduct.sellvalue ?? selectedDataProduct.amount)}</p>}
              </>}

              {service === "electricity" && <>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Prepaid meter number</span><input value={meterNumber} onChange={(e) => setMeterNumber(e.target.value)} inputMode="numeric" placeholder="Enter meter number" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Mobile number for order updates</span><input value={recipient} onChange={(e) => setRecipient(e.target.value)} inputMode="tel" placeholder="e.g. 082 123 4567" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Amount (ZAR)</span><div className="relative"><span className="absolute left-4 top-3 text-slate-500">R</span><input type="number" min="11" max="1000" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></div><span className="mt-1 block text-xs text-slate-500">SIMcloud's electricity service starts at R11, including its service fee.</span></label>
              </>}

              {service === "vouchers" && <>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Voucher product</span><div className="relative"><select value={voucherProductId} onChange={(e) => { setVoucherProductId(e.target.value); const product = catalogue.vouchers.find((item) => String(item.product_id) === e.target.value); if (product?.available_amounts.length) setAmount(String(product.default_amount && product.available_amounts.includes(product.default_amount) ? product.default_amount : product.available_amounts[0])); }} disabled={catalogueLoading || catalogue.vouchers.length === 0} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-50"><option value="">{catalogueLoading ? "Loading vouchers…" : "Choose a voucher"}</option>{catalogue.vouchers.map((item) => <option key={item.product_id} value={item.product_id}>{item.voucher_type}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>
                <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Voucher value</span><div className="relative"><select value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!selectedVoucher} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-50">{(selectedVoucher?.available_amounts ?? []).map((value) => <option key={value} value={value}>{money(value)}</option>)}</select><ChevronDown size={17} className="pointer-events-none absolute right-4 top-3.5 text-slate-400" /></div></label>
              </>}

              <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Email address for your receipt</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50" /></label>

              <button type="button" disabled={busy || (service === "data" && catalogueLoading) || (service === "vouchers" && catalogueLoading)} onClick={continueToCheckout} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{busy ? <><LoaderCircle size={17} className="animate-spin" /> Preparing checkout…</> : <>Continue to secure payment <ArrowRight size={17} /></>}</button>
              {notice && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">{notice}</p>}
              {catalogueError && (service === "data" || service === "vouchers") && <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">{catalogueError}</p>}
              {service === "data" && !catalogueLoading && catalogue.data.length === 0 && <p className="text-xs text-amber-700">Data bundles are temporarily unavailable. Please try again later.</p>}
              {service === "vouchers" && !catalogueLoading && catalogue.vouchers.length === 0 && <p className="text-xs text-amber-700">Voucher products are temporarily unavailable. Please try again later.</p>}
              <p className="text-center text-xs text-slate-400">No account needed. Your payment is verified before an order is sent for fulfilment.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="mx-auto max-w-6xl px-5 py-16 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-wider text-blue-600">Everything in one place</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">The essentials, made easy.</h2></div><p className="max-w-sm text-sm leading-6 text-slate-500">Choose what you need and follow a clear, simple checkout.</p></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(({ id, label, description, icon: Icon }) => <button key={id} onClick={() => { chooseService(id); document.getElementById("topup")?.scrollIntoView({ behavior: "smooth" }); }} className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-slate-200/60"><span className="inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white"><Icon size={22} /></span><h3 className="mt-4 font-bold text-slate-900">{label}</h3><p className="mt-1 text-sm text-slate-500">{description}</p><span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-blue-600">Choose service <ArrowRight size={15} /></span></button>)}
        </div>
      </section>

      <section id="how-it-works" className="border-y border-slate-100 bg-white py-16">
        <div className="mx-auto max-w-6xl px-5 lg:px-8"><div className="mx-auto max-w-xl text-center"><p className="text-sm font-bold uppercase tracking-wider text-blue-600">How it works</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">Three steps. That's it.</h2></div><div className="mt-10 grid gap-8 md:grid-cols-3">{[{n:"01",t:"Choose a service",d:"Select airtime, data, electricity or a voucher."},{n:"02",t:"Add your details",d:"Enter the recipient or meter details and amount."},{n:"03",t:"Pay securely",d:"Pay through Paystack and track the provider result."}].map((step) => <div key={step.n} className="text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-sm font-extrabold text-blue-700">{step.n}</span><h3 className="mt-4 font-bold text-slate-900">{step.t}</h3><p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">{step.d}</p></div>)}</div></div>
      </section>

      <section id="help" className="mx-auto max-w-6xl px-5 py-14 lg:px-8"><div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-slate-900 p-7 text-white sm:flex-row sm:items-center sm:p-10"><div><div className="flex items-center gap-2 text-blue-300"><Headphones size={18} /><span className="text-sm font-bold">NEED A HAND?</span></div><h2 className="mt-2 text-2xl font-bold">We're here to help.</h2><p className="mt-2 max-w-lg text-sm leading-6 text-slate-300">Questions about a top-up? Our support team will be ready to assist.</p></div><a href="mailto:support@topmeup.co.za" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 transition hover:bg-blue-50">Contact support</a></div></section>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between lg:px-8"><span className="font-bold text-slate-800">topmeup<span className="text-blue-600">.</span></span><span>Simple top-ups, without the hassle.</span><span>© {new Date().getFullYear()} Topmeup. All rights reserved.</span></div></footer>
    </main>
  );
}
