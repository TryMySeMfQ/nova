"use client";

import Image from "next/image";
import { startTransition, useActionState, useRef, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { idleState, type ActionState } from "@/features/identity/types";
import { removeImageAction, uploadImageAction } from "../actions";
import { MAX_BYTES, PURPOSE_LABELS, STATUS_LABELS, type ImagePurpose } from "../rules";
import type { OwnImage } from "../server/queries";

type Props = {
  purpose: ImagePurpose;
  /** Set for a team logo; the person must lead the team. */
  teamId?: string;
  current?: OwnImage;
  /** Extra line under the title, for example the minimum size. */
  hint?: string;
};

const STATUS_VARIANT = { pending: "secondary", approved: "default", rejected: "destructive" } as const;

/**
 * Upload of one image (ADR 0009). A new image is always "em análise" until a moderator approves it (D-96);
 * until then the public profile keeps showing the avatar or nothing.
 */
export function ImageUploadField({ purpose, teamId, current, hint }: Props) {
  const [uploadState, uploadAction, uploading] = useActionState(uploadImageAction.bind(null, purpose, teamId ?? null), idleState);
  const [removeState, setRemoveState] = useState<ActionState>(idleState);
  const [removing, setRemoving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const label = PURPOSE_LABELS[purpose];
  const state = removeState.status !== "idle" ? removeState : uploadState;
  const limitMb = MAX_BYTES[purpose] / (1024 * 1024);

  return (
    <div className="grid gap-3 panel p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-heading text-lg font-semibold">{label}</h3>
        {current ? <Badge variant={STATUS_VARIANT[current.status]}>{STATUS_LABELS[current.status]}</Badge> : null}
      </div>
      <p className="text-sm text-muted-foreground">
        JPEG, PNG ou WebP, até {limitMb} MB. {hint} Não envie documentos nem imagens de terceiros. A imagem só aparece no perfil público depois da aprovação da moderação.
      </p>

      {current?.url ? (
        <Image
          src={current.url}
          alt={`${label} enviada`}
          width={purpose === "cover" ? 480 : 128}
          height={purpose === "cover" ? 160 : 128}
          unoptimized
          className={purpose === "cover" ? "h-auto max-h-40 w-full max-w-md rounded-xl object-cover" : "size-32 rounded-xl object-cover"}
        />
      ) : null}
      {current?.status === "rejected" && current.reason ? <p className="text-sm text-destructive">Motivo: {current.reason}</p> : null}

      <FormMessage state={state} />

      <form
        action={(data) => {
          setRemoveState(idleState);
          uploadAction(data);
          if (inputRef.current) inputRef.current.value = "";
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="grid gap-1 text-sm font-medium">
          {current ? `Trocar ${label.toLowerCase()}` : `Escolher ${label.toLowerCase()}`}
          <input
            ref={inputRef}
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            required
            className="block text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-transparent file:px-3 file:py-1.5 file:text-sm"
          />
        </label>
        <Button type="submit" disabled={uploading || removing}>
          {uploading ? "Enviando..." : "Enviar"}
        </Button>
        {current ? (
          <Button
            type="button"
            variant="outline"
            disabled={uploading || removing}
            onClick={() => {
              setRemoving(true);
              startTransition(async () => {
                setRemoveState(await removeImageAction(purpose, teamId ?? null));
                setRemoving(false);
              });
            }}
          >
            {removing ? "Removendo..." : "Remover"}
          </Button>
        ) : null}
      </form>
    </div>
  );
}
