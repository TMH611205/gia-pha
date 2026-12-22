export type Gender = "M" | "F";

/** Ngày có thể khuyết: chỉ có năm, chỉ có ngày tháng, hoặc đủ cả ba. */
export interface PDate {
  d?: number;
  m?: number;
  y?: number;
  lunar?: boolean;
  /** Tháng nhuận, chỉ có nghĩa khi `lunar`. */
  leap?: boolean;
  /** Khoảng chừng, chưa chắc chắn. */
  about?: boolean;
}

export interface Photo {
  /** Tên tệp ảnh trong thư mục ảnh của phả (băm từ nội dung). */
  file: string;
  caption?: string;
}

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  father?: string;
  mother?: string;
  adopted?: boolean;
  /** Con thứ mấy trong nhà, quyết định vai anh em. */
  order?: number;
  birth?: PDate;
  death?: PDate;
  deceased?: boolean;
  /** Tên viết bằng chữ Hán hoặc chữ Nôm. */
  hanNom?: string;
  /** Tên húy, tên tự, tên hiệu, tên thụy. */
  taboo?: string;
  courtesy?: string;
  pseudonym?: string;
  posthumous?: string;
  birthPlace?: string;
  hometown?: string;
  burial?: string;
  job?: string;
  education?: string;
  titles?: string;
  phone?: string;
  email?: string;
  address?: string;
  bio?: string;
  /** Tên chi bắt đầu từ người này; con cháu thừa hưởng. */
  branch?: string;
  /** Ảnh đầu tiên là ảnh chân dung. */
  photos?: Photo[];
  /** Tên tệp ảnh phần mộ. */
  grave?: string;
}

/** Hôn phối. Thứ tự trong `Tree.unions` là thứ tự vợ cả, vợ hai. */
export interface Union {
  a: string;
  b: string;
  date?: PDate;
  divorced?: boolean;
}

/** Việc họ lặp lại hằng năm: chạp họ, họp mặt, tảo mộ... */
export interface ClanEvent {
  id: string;
  title: string;
  d: number;
  m: number;
  lunar: boolean;
  place?: string;
  note?: string;
}

export interface Tree {
  format: 1;
  id: string;
  name: string;
  /** Chữ trên hoành phi và hai vế câu đối. */
  motto?: string;
  coupletRight?: string;
  coupletLeft?: string;
  hometown?: string;
  hall?: string;
  history?: string;
  rules?: string;
  rootId?: string;
  /** Đời của cụ khởi đầu phả này. */
  rootGen: number;
  people: Record<string, Person>;
  unions: Union[];
  events: ClanEvent[];
  updatedAt: string;
}

/** Các trường chữ của một người, dùng chung cho biểu mẫu, Excel và kiểm tra dữ liệu nhập. */
export const TEXT_FIELDS = [
  "hanNom",
  "taboo",
  "courtesy",
  "pseudonym",
  "posthumous",
  "birthPlace",
  "hometown",
  "burial",
  "job",
  "education",
  "titles",
  "phone",
  "email",
  "address",
  "bio",
  "branch",
] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export const FIELD_LABELS: Record<TextField, string> = {
  hanNom: "Tên chữ Hán Nôm",
  taboo: "Tên húy",
  courtesy: "Tên tự",
  pseudonym: "Tên hiệu",
  posthumous: "Tên thụy",
  birthPlace: "Nơi sinh",
  hometown: "Quê quán",
  burial: "Nơi an táng",
  job: "Nghề nghiệp",
  education: "Học vấn",
  titles: "Chức tước, công đức",
  phone: "Điện thoại",
  email: "Email",
  address: "Nơi ở",
  bio: "Tiểu sử",
  branch: "Đứng đầu chi",
};
