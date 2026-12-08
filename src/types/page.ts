export type BlockType =
  | "heading1"
  | "heading2"
  | "paragraph"
  | "bullet_list"
  | "todo"
  | "code"
  | "divider";

export interface PageBlock {
  id: string;
  pageId: string;
  workspaceId: string;
  type: BlockType;
  content: string;
  checked: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageBlockInput {
  id?: string;
  type: BlockType;
  content: string;
  checked?: boolean;
}

export interface PageItem {
  id: string;
  workspaceId: string;
  parentPageId: string | null;
  title: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageDetail extends PageItem {
  blocks: PageBlock[];
}

export interface CreatePageInput {
  workspaceId: string;
  parentPageId?: string | null;
  title?: string;
  blocks?: PageBlockInput[];
}

export interface UpdatePageInput {
  title?: string;
  parentPageId?: string | null;
  blocks?: PageBlockInput[];
}
