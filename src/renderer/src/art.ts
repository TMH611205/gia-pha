// Tranh sơn son thếp vàng, vẽ bằng Z-Image Turbo qua ComfyUI. Nhúng thẳng vào mã như phông chữ,
// vì tệp SVG, PNG, PDF xuất ra phải đứng một mình được.
import sign from "./art/bien.webp?inline";
import cover from "./art/bia.jpg?inline";
import right from "./art/canh-phai.webp?inline";
import left from "./art/canh-trai.webp?inline";
import plate from "./art/cau-doi.webp?inline";
import paper from "./art/giay.jpg?inline";
import corner from "./art/goc.jpg?inline";
import edge from "./art/vien.jpg?inline";

export const ART = { sign, plate, edge, corner, paper, left, right, cover };
