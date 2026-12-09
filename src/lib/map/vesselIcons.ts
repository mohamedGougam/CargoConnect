import type { VesselType } from "@/domain/models";

const ICON_SIZE = 96;

/**
 * One silhouette per normalized vessel class.
 * Color is applied by the map from movement status, so these images stay uncolored.
 */
const ICON_ID: Record<VesselType, string> = {
  container: "cc-vessel-container",
  general_cargo: "cc-vessel-general",
  bulk_carrier: "cc-vessel-bulk",
  tanker: "cc-vessel-tanker",
  ro_ro: "cc-vessel-roro",
  multipurpose: "cc-vessel-multi",
  passenger: "cc-vessel-passenger",
  tug_service: "cc-vessel-tug",
  fishing: "cc-vessel-fishing",
  pleasure: "cc-vessel-pleasure",
  other: "cc-vessel-other",
  unknown: "cc-vessel-unknown",
};

export function vesselIconId(type: VesselType): string {
  return ICON_ID[type] ?? ICON_ID.unknown;
}

export function registerVesselIcons(map: {
  hasImage: (id: string) => boolean;
  addImage: (
    id: string,
    image: ImageData,
    options?: { pixelRatio?: number; sdf?: boolean },
  ) => void;
  removeImage?: (id: string) => void;
}): void {
  (Object.keys(ICON_ID) as VesselType[]).forEach((type) => {
    const id = ICON_ID[type];
    if (map.hasImage(id) && map.removeImage) {
      map.removeImage(id);
    } else if (map.hasImage(id)) {
      return;
    }
    const image = renderShipIcon(type);
    if (image) map.addImage(id, image, { pixelRatio: 2, sdf: true });
  });
}

function renderShipIcon(type: VesselType): ImageData | null {
  const canvas = document.createElement("canvas");
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
  ctx.translate(ICON_SIZE / 2, ICON_SIZE / 2);
  ctx.fillStyle = "#ffffff";
  drawSilhouette(ctx, type);
  ctx.fill();
  return ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
}

function drawSilhouette(ctx: CanvasRenderingContext2D, type: VesselType): void {
  ctx.beginPath();
  switch (type) {
    case "container":
      ctx.moveTo(0, -26);
      ctx.lineTo(8, -16);
      ctx.lineTo(11, 18);
      ctx.lineTo(7, 24);
      ctx.lineTo(-7, 24);
      ctx.lineTo(-11, 18);
      ctx.lineTo(-8, -16);
      break;
    case "bulk_carrier":
      ctx.moveTo(0, -22);
      ctx.lineTo(12, -4);
      ctx.lineTo(13, 14);
      ctx.lineTo(8, 24);
      ctx.lineTo(-8, 24);
      ctx.lineTo(-13, 14);
      ctx.lineTo(-12, -4);
      break;
    case "tanker":
      ctx.moveTo(0, -28);
      ctx.bezierCurveTo(6, -20, 8, -6, 8, 10);
      ctx.lineTo(6, 24);
      ctx.lineTo(-6, 24);
      ctx.lineTo(-8, 10);
      ctx.bezierCurveTo(-8, -6, -6, -20, 0, -28);
      break;
    case "ro_ro":
      ctx.moveTo(0, -20);
      ctx.lineTo(12, -12);
      ctx.lineTo(12, 16);
      ctx.lineTo(8, 24);
      ctx.lineTo(-8, 24);
      ctx.lineTo(-12, 16);
      ctx.lineTo(-12, -12);
      break;
    case "passenger":
      ctx.moveTo(0, -28);
      ctx.lineTo(6, -18);
      ctx.lineTo(7, 16);
      ctx.lineTo(4, 24);
      ctx.lineTo(-4, 24);
      ctx.lineTo(-7, 16);
      ctx.lineTo(-6, -18);
      break;
    case "tug_service":
      ctx.moveTo(0, -16);
      ctx.lineTo(12, 4);
      ctx.lineTo(8, 16);
      ctx.lineTo(-8, 16);
      ctx.lineTo(-12, 4);
      break;
    case "fishing":
      ctx.moveTo(0, -24);
      ctx.lineTo(2, -8);
      ctx.lineTo(9, 6);
      ctx.lineTo(6, 18);
      ctx.lineTo(-6, 18);
      ctx.lineTo(-9, 6);
      ctx.lineTo(-2, -8);
      break;
    case "pleasure":
      ctx.moveTo(0, -28);
      ctx.lineTo(5, 6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-5, 6);
      break;
    case "multipurpose":
      ctx.moveTo(0, -24);
      ctx.lineTo(9, -8);
      ctx.lineTo(10, 8);
      ctx.lineTo(6, 22);
      ctx.lineTo(0, 16);
      ctx.lineTo(-6, 22);
      ctx.lineTo(-10, 8);
      ctx.lineTo(-9, -8);
      break;
    case "other":
      ctx.moveTo(0, -18);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-10, 0);
      break;
    case "general_cargo":
      ctx.moveTo(0, -26);
      ctx.lineTo(10, -4);
      ctx.lineTo(9, 18);
      ctx.lineTo(5, 24);
      ctx.lineTo(-5, 24);
      ctx.lineTo(-9, 18);
      ctx.lineTo(-10, -4);
      break;
    case "unknown":
    default:
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      break;
  }
  ctx.closePath();
}
