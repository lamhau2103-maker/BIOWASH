import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  ChecklistItem,
  InspectionResultCategory,
  RESULT_LABELS,
  Site,
  SITE_TYPE_LABELS,
} from '../types/database';

export interface PrintGroupEntry {
  normKey: string;
  cleanName: string;
  items: ChecklistItem[];
}

export interface PrintItemDraft {
  status: 'pass' | 'fail' | 'na';
  note: string;
}

export interface InspectionPrintSheetProps {
  site: Site;
  inspectorName: string;
  groups: PrintGroupEntry[];
  drafts: Record<string, PrintItemDraft | undefined>;
  stats: {
    total: number;
    answered: number;
    passCount: number;
    failCount: number;
    naCount: number;
    score: number;
    resultCategory: InspectionResultCategory;
  };
  generalNote: string;
  printedAt: Date;
  logoSrc: string;
}

const LOGO_PUBLIC_PATH =
  '/assets/aistudio/23-logo-thai-viet-corporation-removebg-preview__1__370dbc13.png';

/** Hook that preloads the Thai Viet Corporation logo as Base64 data URL so print dialogs never drop the image */
export function usePreloadedLogoDataUrl(): string {
  const [logoSrc, setLogoSrc] = useState<string>(LOGO_PUBLIC_PATH);

  useEffect(() => {
    let active = true;
    fetch(LOGO_PUBLIC_PATH)
      .then((res) => {
        if (!res.ok) throw new Error('Logo fetch failed');
        return res.blob();
      })
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (active && typeof reader.result === 'string') {
            setLogoSrc(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        // Fallback silently to public asset path
      });
    return () => {
      active = false;
    };
  }, []);

  return logoSrc;
}

/** Crisp vector checkbox matching ☑ / ☒ / ✓ / ☐ so glyphs never fail across OS/PDF drivers */
const PrintBoxSymbol: React.FC<{
  kind: 'pass' | 'fail' | 'na';
  checked: boolean;
}> = ({ kind, checked }) => {
  if (!checked) {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 14 14"
        className="inline-block align-middle"
        aria-hidden="true"
      >
        <rect
          x="1.2"
          y="1.2"
          width="11.6"
          height="11.6"
          rx="1.2"
          fill="none"
          stroke="#333333"
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  if (kind === 'fail') {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 14 14"
        className="inline-block align-middle"
        aria-hidden="true"
      >
        <rect
          x="1.2"
          y="1.2"
          width="11.6"
          height="11.6"
          rx="1.2"
          fill="#fff1f2"
          stroke="#111111"
          strokeWidth="1.3"
        />
        <path
          d="M3.8 3.8 L10.2 10.2 M10.2 3.8 L3.8 10.2"
          stroke="#b91c1c"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 14 14"
      className="inline-block align-middle"
      aria-hidden="true"
    >
      <rect
        x="1.2"
        y="1.2"
        width="11.6"
        height="11.6"
        rx="1.2"
        fill={kind === 'pass' ? '#ecfdf5' : '#f1f5f9'}
        stroke="#111111"
        strokeWidth="1.3"
      />
      <path
        d="M3.2 7.2 L5.8 9.8 L10.8 4.2"
        fill="none"
        stroke={kind === 'pass' ? '#047857' : '#1e293b'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

function formatDateDDMMYYYY(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} (${hh}:${mm})`;
}

export const InspectionPrintSheet: React.FC<InspectionPrintSheetProps> = ({
  site,
  inspectorName,
  groups,
  drafts,
  stats,
  generalNote,
  printedAt,
  logoSrc,
}) => {
  const formattedDate = formatDateDDMMYYYY(printedAt);

  return (
    <div className="print-sheet-document bg-white text-[#111111] w-full">
      {/* 1. HEADER: LOGO TOP-LEFT + CENTERED FORM TITLE */}
      <div className="flex items-start justify-between gap-4 pb-2.5 border-b-2 border-[#1e293b]">
        <div className="flex flex-col items-start shrink-0">
          <img
            src={logoSrc}
            alt="Thai Viet Corporation"
            className="h-12 w-auto object-contain"
          />
          <span className="mt-1 text-[8.5pt] font-bold tracking-wide text-[#1e293b] uppercase">
            BỘ PHẬN AN TOÀN SINH HỌC (BIOCARE)
          </span>
        </div>

        <div className="text-right text-[9pt] text-[#334155] leading-snug pt-1">
          <div className="font-semibold">Biểu mẫu kiểm tra hiện trường</div>
          <div>Loại điểm: {SITE_TYPE_LABELS[site.site_type]}</div>
        </div>
      </div>

      <h1 className="text-center font-bold uppercase text-[13.5pt] leading-tight tracking-wide text-[#0f172a] mt-3 mb-3">
        BIÊN BẢN KIỂM TRA ĐIỀU KIỆN ĐIỂM RỬA XE SÁT KHUẨN
      </h1>

      {/* 2. GENERAL INFO BLOCK (2 BALANCED COLUMNS) */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[10pt] border border-[#333333] px-3 py-2 mb-3 bg-[#fafbfc]">
        <div className="space-y-1">
          <div>
            <span className="font-bold">Tên Điểm Rửa: </span>
            <span className="font-semibold text-[#0f172a]">{site.name}</span>
          </div>
          <div>
            <span className="font-bold">Ngày kiểm tra: </span>
            <span>{formattedDate}</span>
          </div>
          <div>
            <span className="font-bold">Nhân viên kiểm tra: </span>
            <span>{inspectorName || '—'}</span>
          </div>
        </div>

        <div className="space-y-1">
          <div>
            <span className="font-bold">Tổng số hạng mục: </span>
            <span>
              {stats.answered}/{stats.total} hạng mục
            </span>
          </div>
          <div>
            <span className="font-bold">Số mục Đạt / Lỗi: </span>
            <span>
              Đạt: <strong>{stats.passCount}</strong> · Không đạt:{' '}
              <strong>{stats.failCount}</strong>
              {stats.naCount > 0 ? ` · K.Áp dụng: ${stats.naCount}` : ''}
            </span>
          </div>
          <div>
            <span className="font-bold">Điểm đánh giá: </span>
            <span>
              <strong>{Math.round(stats.score)}%</strong> ({RESULT_LABELS[stats.resultCategory]})
            </span>
          </div>
        </div>
      </div>

      {/* 3. CHECKLIST TABLE WITH REPEATED THEAD AND NO ROW SPLIT */}
      <table className="print-checklist-table w-full border-collapse text-[9.5pt] leading-snug">
        <thead>
          <tr className="bg-[#e2e8f0] text-[#0f172a] font-bold text-center">
            <th className="w-[38px]">STT</th>
            <th className="text-left">Nội dung kiểm tra</th>
            <th className="w-[82px]">Mức độ</th>
            <th className="w-[40px]">Đạt</th>
            <th className="w-[56px]">Không đạt</th>
            <th className="w-[54px]">K.Áp dụng</th>
            <th className="w-[155px] text-left">Ghi chú / Lỗi thực tế</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((grp, gIdx) => (
            <React.Fragment key={grp.normKey}>
              {/* Major Group Header Row */}
              <tr className="print-group-row bg-[#F1F5F9] font-bold text-[#0f172a]">
                <td colSpan={7} className="text-left px-2 py-1.5">
                  {gIdx + 1}) {grp.cleanName}
                </td>
              </tr>

              {/* Sub-items */}
              {grp.items.map((item, iIdx) => {
                const d = drafts[item.id];
                const isPass = d?.status === 'pass';
                const isFail = d?.status === 'fail';
                const isNa = d?.status === 'na';

                return (
                  <tr key={item.id} className="print-item-row">
                    <td className="text-center font-semibold">
                      {gIdx + 1}.{iIdx + 1}
                    </td>
                    <td className="text-left">{item.title}</td>
                    <td className="text-center text-[8.5pt] font-semibold text-[#991b1b]">
                      {item.is_critical ? 'Nghiêm trọng' : ''}
                    </td>
                    <td className="text-center">
                      <PrintBoxSymbol kind="pass" checked={isPass} />
                    </td>
                    <td className="text-center">
                      <PrintBoxSymbol kind="fail" checked={isFail} />
                    </td>
                    <td className="text-center">
                      <PrintBoxSymbol kind="na" checked={isNa} />
                    </td>
                    <td className="text-left text-[9pt] align-top">
                      {d?.note?.trim() ? d.note.trim() : ''}
                    </td>
                  </tr>
                );
              })}
            </React.Fragment>
          ))}
        </tbody>
      </table>

      {/* 4. FOOTER & SIGNATURES (KEPT TOGETHER AS ONE UNBREAKABLE BLOCK) */}
      <div className="print-footer-block mt-4 space-y-3 text-[10pt]">
        <div className="border border-[#333333] px-3 py-2 rounded-[2px]">
          <div className="font-bold mb-1">Nhận xét / Kết luận chung:</div>
          {generalNote.trim() ? (
            <p className="text-[9.5pt] leading-relaxed whitespace-pre-wrap">
              {generalNote.trim()}
            </p>
          ) : (
            <div className="space-y-2.5 pt-1 text-[#64748b] text-[9pt]">
              <div className="border-b border-dotted border-[#64748b] h-4" />
              <div className="border-b border-dotted border-[#64748b] h-4" />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-6 pt-2 text-center">
          <div>
            <div className="font-bold uppercase text-[9.5pt]">
              NHÂN VIÊN PHỤ TRÁCH BIOCARE
            </div>
            <div className="italic text-[8.5pt] text-[#334155]">
              (Ký và ghi rõ họ tên)
            </div>
            <div className="h-[74px]" />
            {inspectorName && (
              <div className="text-[9.5pt] font-semibold">{inspectorName}</div>
            )}
          </div>

          <div>
            <div className="font-bold uppercase text-[9.5pt]">
              ĐẠI DIỆN CƠ SỞ: {site.name.toUpperCase()}
            </div>
            <div className="italic text-[8.5pt] text-[#334155]">
              (Ký, ghi rõ họ tên và đóng dấu nếu có)
            </div>
            <div className="h-[74px]" />
          </div>
        </div>
      </div>
    </div>
  );
};

interface InspectionPrintPreviewModalProps extends InspectionPrintSheetProps {
  onUpdateGeneralNote: (val: string) => void;
  onClose: () => void;
}

export const InspectionPrintPreviewModal: React.FC<InspectionPrintPreviewModalProps> = ({
  onUpdateGeneralNote,
  onClose,
  ...sheetProps
}) => {
  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 flex items-center justify-center glass-modal-backdrop p-2 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden text-slate-900"
      >
        {/* Top Modal Controls */}
        <div className="p-4 sm:px-6 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Printer className="w-5 h-5 text-sky-600" />
              <span>Xem trước Biên bản in chuẩn A4 dọc</span>
            </h3>
            <p className="text-xs text-slate-600">
              Kiểm tra lại thông tin trước khi in hoặc chọn &ldquo;Lưu dưới dạng PDF&rdquo; trong hộp thoại in.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-4 rounded-xl btn-accent text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>In phiếu / Lưu PDF (A4)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] min-w-[42px] rounded-xl glass-tool flex items-center justify-center"
              aria-label="Đóng xem trước bản in"
            >
              <X className="w-5 h-5 text-slate-700" />
            </button>
          </div>
        </div>

        {/* Optional General Note Editor */}
        <div className="px-4 sm:px-6 py-2.5 bg-sky-50/70 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
            Nhận xét / Kết luận chung (tùy chọn):
          </label>
          <input
            type="text"
            value={sheetProps.generalNote}
            onChange={(e) => onUpdateGeneralNote(e.target.value)}
            placeholder="Nhập kết luận ngắn gọn trước khi in hoặc để trống để ghi tay lên phiếu..."
            className="flex-1 min-h-[38px] px-3 rounded-xl glass-tool text-xs sm:text-sm"
          />
        </div>

        {/* Realistic A4 Portrait Preview Canvas */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-200/80">
          <div className="mx-auto bg-white shadow-2xl border border-slate-300 w-full max-w-[794px] p-[12mm] sm:p-[14mm]">
            <InspectionPrintSheet {...sheetProps} />
          </div>
        </div>
      </div>
    </div>
  );
};
