import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { Card, PageHeader } from "@/components/ui";

export default async function PredictionHome() {
  const locale = await getLocale();
  const id = locale === "id";
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <PageHeader eyebrow="Product 003" title={id ? "Poultry Prediction Engine" : "Poultry Prediction Engine"} lead={id ? "Pemodelan ilmiah dan machine learning tanpa kode pada data unggas Anda." : "No-code scientific modeling and machine learning on your own poultry data."} />
      <div className="mt-8 grid gap-3 md:grid-cols-2">
        <Link href="/poultry-prediction/datasets"><Card className="h-full p-5 hover:border-accent/50"><p className="text-xs font-semibold uppercase tracking-widest text-accent">003.08</p><h2 className="mt-2 text-lg font-semibold">Dataset foundation</h2><p className="mt-1 text-sm leading-relaxed text-muted">{id ? "Impor CSV/JSON, validasi, audit, eksplorasi, dan penyimpanan lokal yang immutable." : "Import CSV/JSON, validate, audit, explore and store immutable dataset versions locally."}</p></Card></Link>
        <Link href="/poultry-prediction/workspace"><Card className="h-full p-5 hover:border-accent/50"><p className="text-xs font-semibold uppercase tracking-widest text-accent">No-code workspace</p><h2 className="mt-2 text-lg font-semibold">{id ? "Latih dan prediksi" : "Train and predict"}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{id ? "Pilih dataset, target, fitur dan model; pelatihan berjalan di Web Worker." : "Select a dataset, target, features and model; training runs in a Web Worker."}</p></Card></Link>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Link href="/poultry-prediction/derived"><Card className="h-full p-4 hover:border-accent/50"><h2 className="text-sm font-semibold">DFI / CFI and FCR</h2><p className="mt-1 text-xs leading-relaxed text-muted">Feed-intake and feed-conversion derivations with interval and basis checks.</p></Card></Link>
        <Link href="/poultry-prediction/egg-production"><Card className="h-full p-4 hover:border-accent/50"><h2 className="text-sm font-semibold">Egg production and forecast</h2><p className="mt-1 text-xs leading-relaxed text-muted">Hen-day/hen-housed calculations plus 7–14 day backtested forecasts.</p></Card></Link>
        <Link href="/poultry-prediction/history"><Card className="h-full p-4 hover:border-accent/50"><h2 className="text-sm font-semibold">History, comparison and backup</h2><p className="mt-1 text-xs leading-relaxed text-muted">Local prediction records, artifact metrics and atomic JSON backup.</p></Card></Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">{id ? "Buka workspace" : "Open workspace"}</Link>
        <Link href="/poultry-prediction/models" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">{id ? "Registry model" : "Model registry"}</Link>
      </div>
      <Card className="mt-4 p-5"><h2 className="text-sm font-semibold">Scientific boundary</h2><p className="mt-2 text-sm leading-relaxed text-muted">{id ? "Tidak ada model yang dianggap valid secara ilmiah sampai data berlisensi dan validasi independen tersedia. Data pengguna tetap lokal dan tidak diunggah." : "No model is considered scientifically valid until licensed data and independent validation exist. User data remains local and is never uploaded."}</p></Card>
    </div>
  );
}
