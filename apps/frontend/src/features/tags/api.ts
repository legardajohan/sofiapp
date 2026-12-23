import { catalogApi, inboxApi } from '../../api/inbox-client.js';
import type { CreateTagPayload, TagDTO, UpdateTagPayload } from './types.js';

// MOB-15: tag management goes through `@sofiapp/api-client` (`catalogApi`), the same calls the mobile
// app makes. The read stays on `inboxApi.listTags` (MOB-06), which the inbox filters share.

export function fetchTags(): Promise<TagDTO[]> {
  return inboxApi.listTags() as Promise<TagDTO[]>;
}

export function createTag(payload: CreateTagPayload): Promise<TagDTO> {
  return catalogApi.tags.create(payload) as Promise<TagDTO>;
}

export function updateTag(id: string, payload: UpdateTagPayload): Promise<TagDTO> {
  return catalogApi.tags.update(id, payload) as Promise<TagDTO>;
}

/** Also removes it from every contact that had it. */
export function deleteTag(id: string): Promise<void> {
  return catalogApi.tags.remove(id);
}
