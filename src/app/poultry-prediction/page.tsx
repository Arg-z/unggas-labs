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
        <Card className="h-full p-5"><p className="text-xs font-semibold uppercase tracking-widest text-accent">Next</p><h2 className="mt-2 text-lg font-semibold">No-code modeling</h2><p className="mt-1 text-sm leading-relaxed text-muted">{id ? "Kontrak fitur, target, validasi dan registry model sudah disiapkan; pelatihan akan datang pada fase berikutnya." : "Feature, target, validation and model-registry contracts are prepared; training arrives in later phases."}</p></Card>
      </div>
      <Card className="mt-4 p-5"><h2 className="text-sm font-semibold">Scientific boundary</h2><p className="mt-2 text-sm leading-relaxed text-muted">{id ? "Tidak ada model yang dianggap valid secara ilmiah sampai data berlisensi dan validasi independen tersedia. Data pengguna tetap lokal dan tidak diunggah." : "No model is considered scientifically valid until licensed data and independent validation exist. User data remains local and is never uploaded."}</p></Card>
    </div>
  );
}
