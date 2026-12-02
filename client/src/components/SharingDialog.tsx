import { useState } from "react";
import { TRPCClientError } from "@trpc/client";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link2, Loader2, X } from "lucide-react";
import { toast } from "sonner";

interface SharingDialogProps {
  tripId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeft: () => void;
}

function inviteErrorMessage(error: unknown) {
  if (!(error instanceof TRPCClientError) || !error.data) return "Sem conexão com o servidor.";
  if (error.data.code === "CONFLICT") return "Você já está nesta viagem.";
  if (error.data.code === "BAD_REQUEST") return "Confira o e-mail.";
  return "Não foi possível adicionar.";
}

export function SharingDialog({ tripId, open, onOpenChange, onLeft }: SharingDialogProps) {
  const utils = trpc.useUtils();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const { data: members, isLoading } = trpc.sharing.members.useQuery({ tripId }, { enabled: open });
  const refresh = () => utils.sharing.members.invalidate({ tripId });

  const invite = trpc.sharing.invite.useMutation({
    onSuccess: (result) => {
      setEmail("");
      refresh();
      toast.success(
        result.status === "added"
          ? `${result.name ?? "A pessoa"} agora participa da viagem.`
          : "A viagem aparece para essa pessoa quando ela criar a conta com esse e-mail."
      );
    },
    onError: (err) => setError(inviteErrorMessage(err)),
  });
  const removeMember = trpc.sharing.removeMember.useMutation({
    onSuccess: refresh,
    onError: () => toast.error("Não foi possível tirar essa pessoa"),
  });
  const cancelInvite = trpc.sharing.cancelInvite.useMutation({
    onSuccess: refresh,
    onError: () => toast.error("Não foi possível cancelar o convite"),
  });
  const leave = trpc.sharing.leave.useMutation({
    onSuccess: () => {
      utils.trips.list.invalidate();
      onOpenChange(false);
      onLeft();
    },
    onError: () => toast.error("Não foi possível sair da viagem"),
  });

  const isOwner = members?.role === "owner";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast.success("Link do site copiado");
    } catch {
      toast.error("Não foi possível copiar o link");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setError("");
          setConfirmLeave(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Compartilhar</DialogTitle>
          <DialogDescription className="sr-only">Pessoas que podem ver e editar esta viagem</DialogDescription>
        </DialogHeader>

        {isLoading || !members ? (
          <div className="h-24 bg-paper-3 motion-safe:animate-pulse" />
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            <li className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{members.owner.name ?? members.owner.email}</span>
                <span className="small-print block truncate">{members.owner.email}</span>
              </span>
              <span className="small-print shrink-0">Criou a viagem</span>
            </li>
            {members.collaborators.map((person) => (
              <li key={person.userId} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{person.name ?? person.email}</span>
                  <span className="small-print block truncate">{person.email}</span>
                </span>
                {isOwner ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Tirar ${person.name ?? person.email} da viagem`}
                    disabled={removeMember.isPending}
                    onClick={() => removeMember.mutate({ tripId, userId: person.userId })}
                  >
                    <X />
                  </Button>
                ) : (
                  <span className="small-print shrink-0">Pode editar</span>
                )}
              </li>
            ))}
            {members.invites.map((invite) => (
              <li key={invite.email} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{invite.email}</span>
                  <span className="small-print block">Aguardando cadastro</span>
                </span>
                {isOwner && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Cancelar convite para ${invite.email}`}
                    disabled={cancelInvite.isPending}
                    onClick={() => cancelInvite.mutate({ tripId, email: invite.email })}
                  >
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {isOwner && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              invite.mutate({ tripId, email });
            }}
            className="space-y-1.5"
          >
            <Label htmlFor="share-email">Adicionar pelo e-mail</Label>
            <div className="flex gap-2">
              <Input
                id="share-email"
                type="email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby="share-error"
                className="min-w-0 flex-1"
              />
              <Button type="submit" disabled={invite.isPending} aria-busy={invite.isPending}>
                {invite.isPending ? <Loader2 className="motion-safe:animate-spin" /> : "Adicionar"}
              </Button>
            </div>
            <p id="share-error" className="min-h-[1lh] text-sm text-error" aria-live="polite">
              {error}
            </p>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Link2 /> Copiar link do site
          </Button>
          {members && !isOwner &&
            (confirmLeave ? (
              <span className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(false)}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={leave.isPending}
                  onClick={() => leave.mutate({ tripId })}
                >
                  Sair mesmo
                </Button>
              </span>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(true)}>
                Sair da viagem
              </Button>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
