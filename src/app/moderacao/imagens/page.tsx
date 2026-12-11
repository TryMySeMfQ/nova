import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireStaff } from "@/features/identity/server/viewer";
import { ImageReviewForm } from "@/features/images/components/image-review-form";
import { PURPOSE_LABELS } from "@/features/images/rules";
import { listPendingImages } from "@/features/images/server/queries";

export const metadata: Metadata = { title: "Moderação de imagens", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ImageModerationPage() {
  return (
    <PageShell
      title="Imagens aguardando revisão"
      description="Fotos, logotipos e capas só ficam públicos depois de aprovados. Rejeite imagens impróprias, com dados pessoais ou de terceiros."
      width="full"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Queue />
      </Suspense>
    </PageShell>
  );
}

async function Queue() {
  await requireStaff("/moderacao/imagens");
  const queue = await listPendingImages();

  if (!queue) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar a fila agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/moderacao" className="text-primary-text underline underline-offset-4">
          Voltar à moderação
        </Link>
      </p>
      {queue.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Nenhuma imagem aguardando revisão</p>
          <p className="mt-1 text-sm text-muted-foreground">Quando alguém enviar uma imagem, ela aparece aqui.</p>
        </div>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {queue.map((image) => (
            <li key={image.id} className="grid gap-4 panel p-5">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">
                  {PURPOSE_LABELS[image.purpose]} de {image.ownerName}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {image.ownerKind === "team" ? "Equipe" : "Perfil"} · enviada em {dateFormat.format(new Date(image.createdAt))}
                </p>
              </div>
              {image.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimizable.
                <img src={image.url} alt={`${PURPOSE_LABELS[image.purpose]} enviada por ${image.ownerName}`} className="max-h-80 w-full rounded-xl object-contain" />
              ) : (
                <p className="text-sm text-destructive">Não foi possível carregar a prévia.</p>
              )}
              <ImageReviewForm id={image.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
