"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateProfileAction } from "../actions";
import {
  AVAILABILITIES,
  AVAILABILITY_LABELS,
  COMPANY_SIZE_LABELS,
  COMPANY_SIZES,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  WORK_MODE_LABELS,
  WORK_MODES,
  type AccountRole,
} from "../constants";
import { idleState } from "../types";

type ProfileFormProps = {
  role: AccountRole;
  initial: {
    displayName: string;
    bio: string;
    isPublic: boolean;
    githubUrl: string;
    /** Developer-only fields; omitted when they could not be read. */
    professional?: Professional;
    /** Client-only fields; omitted when they could not be read. */
    company?: Company;
  };
};

type Company = {
  sector: string;
  foundedYear: string;
  companySize: string;
  location: string;
  websiteUrl: string;
  linkedinUrl: string;
  contactEmail: string;
  contactPhone: string;
  contactPublic: boolean;
};

type Professional = {
  headline: string;
  specialty: string;
  experienceLevel: string;
  location: string;
  languages: string;
  availability: string;
  workMode: string;
  linkedinUrl: string;
  websiteUrl: string;
};

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

function SelectField({
  id,
  label,
  options,
  defaultValue,
  error,
}: {
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaultValue: string;
  error?: string;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        name={id}
        defaultValue={defaultValue}
        className={selectClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <option value="">Não informar</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const toOptions = (values: readonly string[], labels: Record<string, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export function ProfileForm({ role, initial }: ProfileFormProps) {
  const [state, formAction, pending] = useActionState(updateProfileAction, idleState);
  const errors = state.fieldErrors ?? {};
  const isDeveloper = role === "developer";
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

      {isDeveloper ? (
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

      {isDeveloper && initial.professional ? (
        <fieldset className="grid gap-6 border-t border-border pt-8">
          <legend className="font-heading text-lg font-semibold">Perfil profissional</legend>
          <p className="text-sm text-muted-foreground">
            Tudo é opcional e declarado por você; a Nova não verifica. Aparece no perfil público quando ele estiver ativado.
          </p>
          <TextField id="headline" name="headline" label="Título profissional" placeholder="Desenvolvedora front-end" maxLength={80} defaultValue={state.values?.headline ?? initial.professional.headline} error={errors.headline?.[0]} />
          <TextField id="specialty" name="specialty" label="Especialidade" placeholder="Interfaces web acessíveis" maxLength={60} defaultValue={state.values?.specialty ?? initial.professional.specialty} error={errors.specialty?.[0]} />
          <div className="grid gap-6 sm:grid-cols-3">
            <SelectField id="experienceLevel" label="Experiência" options={toOptions(EXPERIENCE_LEVELS, EXPERIENCE_LABELS)} defaultValue={state.values?.experienceLevel ?? initial.professional.experienceLevel} error={errors.experienceLevel?.[0]} />
            <SelectField id="availability" label="Disponibilidade" options={toOptions(AVAILABILITIES, AVAILABILITY_LABELS)} defaultValue={state.values?.availability ?? initial.professional.availability} error={errors.availability?.[0]} />
            <SelectField id="workMode" label="Preferência de trabalho" options={toOptions(WORK_MODES, WORK_MODE_LABELS)} defaultValue={state.values?.workMode ?? initial.professional.workMode} error={errors.workMode?.[0]} />
          </div>
          <TextField id="location" name="location" label="Localização" placeholder="Salvador, BA" maxLength={80} defaultValue={state.values?.location ?? initial.professional.location} error={errors.location?.[0]} />
          <TextField id="languages" name="languages" label="Idiomas" placeholder="Português, Inglês" hint="Separe por vírgula. No máximo 8." defaultValue={state.values?.languages ?? initial.professional.languages} error={errors.languages?.[0]} />
          <TextField id="linkedinUrl" name="linkedinUrl" label="LinkedIn" placeholder="linkedin.com/in/seu-nome" maxLength={120} inputMode="url" autoComplete="off" defaultValue={state.values?.linkedinUrl ?? initial.professional.linkedinUrl} error={errors.linkedinUrl?.[0]} />
          <TextField id="websiteUrl" name="websiteUrl" label="Site pessoal" placeholder="seusite.com.br" maxLength={200} inputMode="url" autoComplete="off" defaultValue={state.values?.websiteUrl ?? initial.professional.websiteUrl} error={errors.websiteUrl?.[0]} />
        </fieldset>
      ) : null}

      {!isDeveloper && initial.company ? (
        <fieldset className="grid gap-6 border-t border-border pt-8">
          <legend className="font-heading text-lg font-semibold">Perfil da empresa</legend>
          <p className="text-sm text-muted-foreground">
            Tudo é opcional. O nome acima é o da empresa e a bio é a descrição institucional. Só aparece para outras pessoas se o perfil estiver público.
          </p>
          <TextField id="sector" name="sector" label="Setor de atuação" placeholder="Logística" maxLength={60} defaultValue={state.values?.sector ?? initial.company.sector} error={errors.sector?.[0]} />
          <div className="grid gap-6 sm:grid-cols-2">
            <TextField id="foundedYear" name="foundedYear" label="Ano de fundação" placeholder="2015" inputMode="numeric" maxLength={4} defaultValue={state.values?.foundedYear ?? initial.company.foundedYear} error={errors.foundedYear?.[0]} />
            <SelectField id="companySize" label="Tamanho da empresa" options={toOptions(COMPANY_SIZES, COMPANY_SIZE_LABELS)} defaultValue={state.values?.companySize ?? initial.company.companySize} error={errors.companySize?.[0]} />
          </div>
          <TextField id="location" name="location" label="Localização" placeholder="Salvador, BA" maxLength={80} defaultValue={state.values?.location ?? initial.company.location} error={errors.location?.[0]} />
          <TextField id="websiteUrl" name="websiteUrl" label="Site oficial" placeholder="suaempresa.com.br" maxLength={200} inputMode="url" autoComplete="off" defaultValue={state.values?.websiteUrl ?? initial.company.websiteUrl} error={errors.websiteUrl?.[0]} />
          <TextField id="linkedinUrl" name="linkedinUrl" label="LinkedIn da empresa" placeholder="linkedin.com/company/sua-empresa" maxLength={140} inputMode="url" autoComplete="off" hint="Ajuda a confirmar que a empresa existe. Use a página da empresa, não um perfil pessoal." defaultValue={state.values?.linkedinUrl ?? initial.company.linkedinUrl} error={errors.linkedinUrl?.[0]} />
          <div className="grid gap-6 sm:grid-cols-2">
            <TextField id="contactEmail" name="contactEmail" label="E-mail comercial" type="email" maxLength={254} autoComplete="off" defaultValue={state.values?.contactEmail ?? initial.company.contactEmail} error={errors.contactEmail?.[0]} />
            <TextField id="contactPhone" name="contactPhone" label="Telefone comercial" type="tel" maxLength={20} autoComplete="off" defaultValue={state.values?.contactPhone ?? initial.company.contactPhone} error={errors.contactPhone?.[0]} />
          </div>
          <div className="flex items-start gap-3 panel p-4">
            <Checkbox
              id="contactPublic"
              name="contactPublic"
              defaultChecked={state.values ? state.values.contactPublic === "on" : initial.company.contactPublic}
              className="mt-0.5"
              aria-describedby="contactPublic-hint"
            />
            <div className="grid gap-1">
              <Label htmlFor="contactPublic">Mostrar o contato no perfil público</Label>
              <p id="contactPublic-hint" className="text-sm text-muted-foreground">
                Desmarcado, o e-mail e o telefone ficam só para você, mesmo com o perfil público.
              </p>
            </div>
          </div>
        </fieldset>
      ) : null}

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
            {isDeveloper
              ? "Quando ativado, qualquer pessoa com o link vê seu nome e sua bio. Desative para que só você veja o perfil."
              : "Quando ativado, qualquer pessoa com o link vê o perfil da empresa e os projetos publicados. Os dados dos responsáveis e o e-mail de login nunca aparecem."}
          </p>
        </div>
      </div>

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
