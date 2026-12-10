"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateProfileAction } from "../actions";
import type { AccountRole } from "../constants";
import { idleState } from "../types";

type ProfileFormProps = {
  role: AccountRole;
  initial: { displayName: string; bio: string; isPublic: boolean; githubUrl: string };
};

export function ProfileForm({ role, initial }: ProfileFormProps) {
  const [state, formAction, pending] = useActionState(updateProfileAction, idleState);
  const errors = state.fieldErrors ?? {};
  const canBePublic = role === "developer";
  const [bioLength, setBioLength] = useState((state.values?.bio ?? initial.bio).length);

  return (
    <form action={formAction} className="grid gap-8" noValidate>
      <FormMessage state={state} />

      <h2 className="font-heading text-2xl font-semibold">Editar perfil</h2>

      <TextField
        id="displayName"
        name="displayName"
        label="Nome de exibição"
        required
        maxLength={80}
        defaultValue={state.values?.displayName ?? initial.displayName}
        error={errors.displayName?.[0]}
      />

      <div className="grid gap-2">
        <Label htmlFor="bio">Bio</Label>
        <Textarea
          id="bio"
          name="bio"
          rows={5}
          maxLength={500}
          onChange={(event) => setBioLength(event.target.value.length)}
          defaultValue={state.values?.bio ?? initial.bio}
          aria-describedby={["bio-hint", errors.bio ? "bio-error" : null]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={errors.bio ? true : undefined}
        />
        <p id="bio-hint" className="flex justify-between gap-4 text-sm text-muted-foreground">
          <span>Conte, em poucas palavras, quem você é.</span>
          <span aria-hidden="true">{bioLength} / 500</span>
        </p>
        {errors.bio ? (
          <p id="bio-error" className="text-sm text-destructive">
            {errors.bio[0]}
          </p>
        ) : null}
      </div>

      {canBePublic ? (
        <TextField
          id="githubUrl"
          name="githubUrl"
          label="GitHub"
          placeholder="github.com/seu-usuario"
          maxLength={80}
          inputMode="url"
          autoComplete="off"
          defaultValue={state.values?.githubUrl ?? initial.githubUrl}
          hint="Opcional. Aparece no seu perfil público."
          error={errors.githubUrl?.[0]}
        />
      ) : null}

      {canBePublic ? (
        <div className="flex items-start gap-3 panel p-4">
          <Checkbox
            id="isPublic"
            name="isPublic"
            defaultChecked={initial.isPublic}
            className="mt-0.5"
            aria-describedby="isPublic-hint"
          />
          <div className="grid gap-1">
            <Label htmlFor="isPublic">Perfil público</Label>
            <p id="isPublic-hint" className="text-sm text-muted-foreground">
              Quando ativado, qualquer pessoa com o link vê seu nome e sua bio. Desative
              para que só você veja o perfil.
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Perfis de contratante não são públicos nesta versão.
        </p>
      )}

      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="justify-self-start"
      >
        {pending ? "Salvando…" : "Salvar perfil"}
      </Button>
    </form>
  );
}
