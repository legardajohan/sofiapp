// MOB-13: the Organizer's contracts live in `@sofiapp/shared/organizer`, shared with the mobile
// app. The web keeps its names as aliases (rule 8: nothing is renamed on the way).
export type {
  OrganizerState as EstadoOrganizador,
  CloseReasonKey as MotivoKey,
  UserRefDTO as UsuarioRef,
  OrganizerItemDTO as OrganizadorPendienteDTO,
  PendingEventType as TipoEventoPendiente,
  ScheduleSnapshotDTO as ProgramacionDTO,
  PendingEventDTO as PendienteEventoDTO,
  CloseReasonsDTO as MotivosCierreDTO,
  ActiveRemindersDTO as ActivosDTO,
  OrganizerCountsDTO as ConteosDTO,
  OrganizerPage as OrganizadorPage,
  PendingActivityPage as ActividadPage,
  OrganizerFilters as FiltrosOrganizador,
  ClosePendingBody as CerrarPendienteInput,
  PostponePendingBody as PosponerPendienteInput,
  ManageablePending as PendienteGestionable,
} from '@sofiapp/shared/organizer';
