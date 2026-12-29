import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  HandCoins,
  HelpCircle,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  Tags,
  Trash2,
  TriangleAlert,
  UserRoundCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DestinoSelector } from '@/components/users/DestinoSelector';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { destinoCompleto } from '@sofiapp/shared';
import { useTenantUsers } from '../../users/hooks/useTenantUsers.js';
import { useSaveHandoffSettings } from '../hooks/useHandoffSettings.js';
import { TriggerCard } from './TriggerCard.js';
import { TermList } from './TermList.js';
import { CondicionDialog } from './CondicionDialog.js';
import { AsignacionDialog } from './AsignacionDialog.js';
import {
  CONDICIONES_MAX,
  MENSAJE_TRANSICION_MAX,
  type CondicionExtra,
  type HandoffReglas,
  type HandoffSettings,
  type NivelMinimoInteres,
} from '../types.js';

interface HandoffSettingsFormProps {
  settings: HandoffSettings;
}


export function HandoffSettingsForm({ settings }: HandoffSettingsFormProps): React.ReactElement {
  const [activo, setActivo] = useState(settings.activo);
  // AUTH-06: un solo valor para «a quién va»: usuario o grupo, criterio, en línea y reserva.
  const [destino, setDestino] = useState(settings.destino);
  const [mensajeTransicion, setMensajeTransicion] = useState(settings.mensajeTransicion);
  const [reglas, setReglas] = useState<HandoffReglas>(settings.reglas);
  const [condicionesExtras, setCondicionesExtras] = useState(settings.condicionesExtras);
  const [announceHumanOption, setAnnounceHumanOption] = useState(settings.announceHumanOption);
  // `null` = el diálogo está cerrado; `{ condicion: null }` = abierto para crear una nueva.
  const [editando, setEditando] = useState<{ condicion: CondicionExtra | null } | null>(null);
  const [viendoAsignacion, setViendoAsignacion] = useState(false);

  const guardar = useSaveHandoffSettings();
  const { data: usuarios } = useTenantUsers({ alAbrir: true });

  // Tras guardar, el servidor devuelve la versión canónica: el formulario se resincroniza con ella
  // para que "descartar" vuelva a lo guardado y no a lo heredado de fábrica.
  useEffect(() => {
    setActivo(settings.activo);
    setDestino(settings.destino);
    setMensajeTransicion(settings.mensajeTransicion);
    setReglas(settings.reglas);
    setCondicionesExtras(settings.condicionesExtras);
    setAnnounceHumanOption(settings.announceHumanOption);
  }, [settings]);

  function actualizarRegla<K extends keyof HandoffReglas>(
    clave: K,
    cambios: Partial<HandoffReglas[K]>,
  ): void {
    setReglas((prev) => ({ ...prev, [clave]: { ...prev[clave], ...cambios } }));
  }

  const actual = {
    activo,
    destino,
    mensajeTransicion,
    reglas,
    condicionesExtras,
    announceHumanOption,
  };
  const guardado = {
    activo: settings.activo,
    destino: settings.destino,
    mensajeTransicion: settings.mensajeTransicion,
    reglas: settings.reglas,
    condicionesExtras: settings.condicionesExtras,
    announceHumanOption: settings.announceHumanOption,
  };
  const hayCambios = JSON.stringify(actual) !== JSON.stringify(guardado);

  // Encender la transferencia sin ningún disparador la deja sin efecto: es un error de
  // configuración silencioso, así que se bloquea el guardado en vez de dejar que ocurra.
  const algunDisparador =
    Object.values(reglas).some((r) => r.activa) || condicionesExtras.some((c) => c.activa);
  const listasNoVacias =
    (!reglas.explicitRequest.activa || reglas.explicitRequest.frases.length > 0) &&
    (!reglas.keyword.activa || reglas.keyword.palabras.length > 0);
  const esValido =
    mensajeTransicion.trim().length > 0 &&
    destinoCompleto(destino) &&
    (!activo || (algunDisparador && listasNoVacias));
  const puedeGuardar = hayCambios && esValido && !guardar.isPending;

  function descartar(): void {
    setActivo(settings.activo);
    setDestino(settings.destino);
    setMensajeTransicion(settings.mensajeTransicion);
    setReglas(settings.reglas);
    setCondicionesExtras(settings.condicionesExtras);
    setAnnounceHumanOption(settings.announceHumanOption);
  }

  /** Guardar una condición del diálogo: sustituye la que tenga su `key`, o la añade al final. */
  function guardarCondicion(condicion: CondicionExtra): void {
    setCondicionesExtras((prev) => {
      const i = prev.findIndex((c) => c.key === condicion.key);
      if (i === -1) return [...prev, condicion];
      return prev.map((c, j) => (j === i ? condicion : c));
    });
  }

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (!puedeGuardar) return;
    guardar.mutate({
      activo,
      destino,
      mensajeTransicion: mensajeTransicion.trim(),
      reglas,
      condicionesExtras,
      announceHumanOption,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* 1. El interruptor maestro va primero porque gobierna todo lo que viene debajo. */}
      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <div className="flex items-start gap-3">
          <div
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
              activo ? 'bg-primary' : 'bg-muted'
            }`}
          >
            <ArrowRightLeft
              className={`size-4 ${activo ? 'text-primary-foreground' : 'text-secondary-foreground'}`}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="handoff-activo" className="text-base font-semibold text-foreground">
              Transferir conversaciones a una persona
            </label>
            <p id="handoff-activo-ayuda" className="mt-0.5 text-sm text-muted-foreground">
              Con esto encendido, Sofi deja de responder en el momento en que se cumple alguna de
              las condiciones de abajo y le pasa la conversación a un asesor.
            </p>
          </div>
          <Switch
            id="handoff-activo"
            checked={activo}
            onCheckedChange={setActivo}
            aria-describedby="handoff-activo-ayuda"
          />
        </div>
        {!(activo && reglas.explicitRequest.activa) && (
          <p className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-sm text-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            Ahora tus clientes no tienen cómo pedir una persona cuando los atiende Sofi. WhatsApp exige
            ofrecer esa salida: enciende la transferencia y la condición «Pide hablar con una persona»
            si tu equipo puede atenderlas.
          </p>
        )}
      </section>

      {/* 2. Los cuatro disparadores, en el mismo orden en que los evalúa el backend. */}
      <div className="space-y-3">
        <h2 className="text-sm font-medium text-secondary-foreground">
          Cuándo transferir
          {activo && !algunDisparador && (
            <span className="ml-2 font-normal text-destructive">
              Elige al menos una condición.
            </span>
          )}
        </h2>

        <TriggerCard
          id="handoff-explicit"
          icon={UserRoundCheck}
          titulo="Pide hablar con una persona"
          descripcion="El cliente escribe algo como «quiero hablar con un asesor». Sofi ni siquiera intenta responder: transfiere de inmediato."
          activa={reglas.explicitRequest.activa}
          disabled={!activo}
          onToggle={(activa) => actualizarRegla('explicitRequest', { activa })}
        >
          <TermList
            id="handoff-frases"
            label="Frases que cuentan como petición"
            ayuda="Vienen unas cuantas de fábrica. Se comparan sin distinguir mayúsculas ni tildes, y solo coinciden como frase completa."
            placeholder="quiero hablar con alguien"
            terminos={reglas.explicitRequest.frases}
            onChange={(frases) => actualizarRegla('explicitRequest', { frases })}
          />
          {announceHumanOption !== undefined && (
            <div className="mt-4 flex items-start justify-between gap-4 border-t border-border pt-4">
              <div className="space-y-0.5">
                <Label htmlFor="handoff-announce">Decirlo en la primera respuesta</Label>
                <p id="handoff-announce-ayuda" className="text-xs text-muted-foreground">
                  {reglas.explicitRequest.frases[0]
                    ? `Sofi añadirá: «Si prefieres que te atienda una persona, escribe «${reglas.explicitRequest.frases[0]}»». Actívalo solo si alguien de tu equipo responde.`
                    : 'Añade una frase arriba para poder anunciarla.'}
                </p>
              </div>
              <Switch
                id="handoff-announce"
                checked={announceHumanOption}
                onCheckedChange={setAnnounceHumanOption}
                aria-describedby="handoff-announce-ayuda"
              />
            </div>
          )}
        </TriggerCard>

        <TriggerCard
          id="handoff-keyword"
          icon={Tags}
          titulo="Menciona una palabra clave"
          descripcion="Temas que prefieres que atienda siempre una persona, aunque Sofi supiera responderlos."
          activa={reglas.keyword.activa}
          disabled={!activo}
          onToggle={(activa) => actualizarRegla('keyword', { activa })}
        >
          <TermList
            id="handoff-palabras"
            label="Palabras clave"
            ayuda="Coinciden como palabra completa: «asesor» no se activa dentro de «asesoría»."
            placeholder="reclamo"
            terminos={reglas.keyword.palabras}
            onChange={(palabras) => actualizarRegla('keyword', { palabras })}
          />
        </TriggerCard>

        <TriggerCard
          id="handoff-confianza"
          icon={HelpCircle}
          titulo="Sofi no encuentra la respuesta"
          descripcion="Cuando tu base de conocimiento no cubre lo que preguntan y Sofi tendría que admitir que no sabe."
          activa={reglas.lowConfidence.activa}
          disabled={!activo}
          onToggle={(activa) => actualizarRegla('lowConfidence', { activa })}
        >
          <p className="text-xs text-muted-foreground">
            Un saludo o un «gracias» no cuentan: solo se transfiere cuando había algo que buscar y
            no se encontró. Si reescribes las instrucciones del asistente, conserva la frase con la
            que admite que no tiene información — es la señal que usa esta condición.
          </p>
        </TriggerCard>

        <TriggerCard
          id="handoff-compra"
          icon={HandCoins}
          titulo="Muestra intención de compra"
          descripcion="El cliente quiere matricularse, pagar o cerrar. Recibe la respuesta de Sofi y, en el mismo mensaje, el aviso de que ya lo atiende alguien."
          activa={reglas.intentPurchase.activa}
          disabled={!activo}
          onToggle={(activa) => actualizarRegla('intentPurchase', { activa })}
        >
          <div className="space-y-2">
            <Label htmlFor="handoff-nivel">Transferir a partir de</Label>
            <Select
              value={reglas.intentPurchase.nivelMinimo}
              onValueChange={(v) =>
                actualizarRegla('intentPurchase', { nivelMinimo: v as NivelMinimoInteres })
              }
            >
              <SelectTrigger id="handoff-nivel" className="w-full sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="caliente">Quiere cerrar ahora</SelectItem>
                <SelectItem value="tibio">Compara precios o condiciones</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Esta condición consulta al modelo en cada mensaje, así que consume algo más que las
              demás. «Compara precios» transfiere antes, pero también con más frecuencia.
            </p>
          </div>
        </TriggerCard>

        {/* Las condiciones que escribió el admin (HU-IA-07). Van después de las cuatro de fábrica,
            en el mismo orden en que las evalúa el backend. */}
        {condicionesExtras.map((condicion, i) => (
          <TriggerCard
            key={condicion.key}
            id={`handoff-extra-${condicion.key}`}
            icon={SlidersHorizontal}
            titulo={condicion.nombre}
            descripcion={`Transfiere cuando el cliente escribe ${condicion.palabras
              .slice(0, 3)
              .map((p) => `«${p}»`)
              .join(', ')}${condicion.palabras.length > 3 ? ' o alguna más.' : '.'}`}
            activa={condicion.activa}
            disabled={!activo}
            onToggle={(activa) =>
              setCondicionesExtras((prev) =>
                prev.map((c, j) => (j === i ? { ...c, activa } : c)),
              )
            }
            acciones={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => setEditando({ condicion })}
                  aria-label={`Editar la condición ${condicion.nombre}`}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-destructive"
                  onClick={() =>
                    setCondicionesExtras((prev) => prev.filter((c) => c.key !== condicion.key))
                  }
                  aria-label={`Eliminar la condición ${condicion.nombre}`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </>
            }
          >
            <TermList
              id={`handoff-extra-${condicion.key}-palabras`}
              label="Palabras que la activan"
              ayuda="Coinciden como palabra completa: «factura» no se activa dentro de «facturación»."
              placeholder="factura"
              terminos={condicion.palabras}
              onChange={(palabras) =>
                setCondicionesExtras((prev) =>
                  prev.map((c, j) => (j === i ? { ...c, palabras } : c)),
                )
              }
            />
          </TriggerCard>
        ))}

        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          disabled={condicionesExtras.length >= CONDICIONES_MAX}
          onClick={() => setEditando({ condicion: null })}
        >
          <Plus className="size-4" aria-hidden="true" />
          {condicionesExtras.length >= CONDICIONES_MAX
            ? `Máximo ${CONDICIONES_MAX} condiciones propias`
            : 'Añadir condición'}
        </Button>
      </div>

      {/* 3. El destino va al final: solo importa una vez que hay algún disparador encendido. */}
      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
            <MessageSquareText className="size-4 text-secondary-foreground" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-foreground">Asignación y aviso</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              A quién le llega la conversación y qué se le dice al cliente mientras tanto.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setViendoAsignacion(true)}
          >
            <BarChart3 className="size-4" aria-hidden="true" />
            Ver asignación
          </Button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="space-y-2">
            <div className="max-w-xl">
              <DestinoSelector
                idPrefix="handoff"
                etiqueta="Quién recibe la conversación"
                value={destino}
                onChange={(d) => d && setDestino(d)}
                usuarios={usuarios}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Si la conversación ya tiene a alguien asignado, se queda con esa persona: transferir no se
              la quita a quien la lleva.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="handoff-mensaje">Mensaje para el cliente</Label>
              <span className="text-xs tabular-nums text-muted-foreground">
                {mensajeTransicion.length.toLocaleString('es-CO')} /{' '}
                {MENSAJE_TRANSICION_MAX.toLocaleString('es-CO')}
              </span>
            </div>
            <Textarea
              id="handoff-mensaje"
              value={mensajeTransicion}
              onChange={(e) => setMensajeTransicion(e.target.value)}
              maxLength={MENSAJE_TRANSICION_MAX}
              rows={3}
              aria-describedby="handoff-mensaje-ayuda"
            />
            <p id="handoff-mensaje-ayuda" className="text-xs text-muted-foreground">
              Lo lee el cliente por WhatsApp. Evita prometer un plazo: nadie sabe todavía cuándo va
              a responder el asesor.
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button type="button" variant="ghost" disabled={!hayCambios || guardar.isPending} onClick={descartar}>
          Descartar cambios
        </Button>
        <Button type="submit" disabled={!puedeGuardar} className="sm:w-40">
          {guardar.isPending ? (
            <>
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Guardando
            </>
          ) : (
            <>
              <Save className="size-4" aria-hidden="true" />
              Guardar cambios
            </>
          )}
        </Button>
      </div>

      {/* Fuera del flujo del formulario: Radix los lleva a un portal. Ninguno guarda contra el
          servidor — el diálogo de condición devuelve al estado de arriba, y el de asignación solo
          lee. Así «Descartar cambios» sigue significando lo mismo. */}
      <CondicionDialog
        open={editando !== null}
        onOpenChange={(open) => !open && setEditando(null)}
        condicion={editando?.condicion ?? null}
        keysUsadas={condicionesExtras.map((c) => c.key)}
        onGuardar={guardarCondicion}
      />
      <AsignacionDialog open={viendoAsignacion} onOpenChange={setViendoAsignacion} />
    </form>
  );
}
