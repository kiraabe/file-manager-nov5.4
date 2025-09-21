/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

/**
 * File sharing types
 */
export interface ShareFileRequest {
  userIds: string[];
  caption?: string;
}

export interface ShareFileResponse {
  message: string;
  sharedWith: number;
}

export interface SharedFileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modifiedAt: Date;
  sharedWith?: number;
  sharedBy?: string;
  sharedWithUsers?: string[];
  sharedAt?: Date;
  caption?: string;
  message?: string;
}

export interface GetSharedFilesResponse {
  sharedWithMe: SharedFileItem[];
  sharedByMe: SharedFileItem[];
}

export interface UserSearchResult {
  id: string;
  name: string;
  email: string;
  department?: string;
  role?: string;
}

export interface UserSearchResponse {
  users: UserSearchResult[];
}

export interface DownloadFileResponse {
  downloadUrl: string;
  fileName: string;
  fileSize: number;
  message: string;
}
