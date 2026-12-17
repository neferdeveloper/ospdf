export interface RecentFile {
  name: string;
  meta: string;
  tone: "photo" | "paper" | "cover" | "sheet";
  caption: string;
}

export const RECENT_FILES: RecentFile[] = [
  { name: "Travel Plans 2025.pdf", meta: "2.4 MB · 2 hours ago", tone: "photo", caption: "Amalfi" },
  { name: "Project Proposal.pdf", meta: "1.8 MB · 5 hours ago", tone: "paper", caption: "Proposal" },
  { name: "Brand Guidelines.pdf", meta: "4.2 MB · 1 day ago", tone: "cover", caption: "Brand" },
  { name: "Invoice_0428.pdf", meta: "320 KB · 2 days ago", tone: "sheet", caption: "Invoice" },
  { name: "Marketing Deck.pdf", meta: "8.7 MB · 3 days ago", tone: "photo", caption: "Q3 Deck" },
];

export interface StorageFolder {
  name: string;
  size: string;
}

export const STORAGE = {
  used: "2.3 GB",
  total: "5 GB",
  ratio: 0.46,
  folders: [
    { name: "Documents", size: "1.1 GB" },
    { name: "Projects", size: "620 MB" },
    { name: "Personal", size: "420 MB" },
    { name: "Archive", size: "180 MB" },
  ] satisfies StorageFolder[],
};
