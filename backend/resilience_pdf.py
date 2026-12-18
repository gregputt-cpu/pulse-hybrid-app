"""Lightweight zero-dependency PDF 1.4 generator for Pulse Clinical Resilience Summary."""

from typing import Any, Dict, List, Optional, Tuple
import resilience_constants


_PAGE_W = 595.0
_PAGE_H = 842.0
_MARGIN_L = 42.0
_MARGIN_R = 42.0
_TOP_Y = 796.0
_BOTTOM_Y = 48.0
_CONTENT_W = _PAGE_W - _MARGIN_L - _MARGIN_R


def _sanitize_pdf_text(raw: Any, max_len: int = 240) -> str:
    if raw is None:
        return ""
    s = str(raw)
    replacements = {
        "\u2014": "--",
        "\u2013": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "*",
        "\u2192": "->",
        "\u2264": "<=",
        "\u2265": ">=",
        "\r": " ",
        "\n": " ",
        "\t": " ",
    }
    for src, dst in replacements.items():
        s = s.replace(src, dst)
    cleaned = "".join(ch if 32 <= ord(ch) <= 126 else "?" for ch in s)
    cleaned = " ".join(cleaned.split())
    if max_len > 0 and len(cleaned) > max_len:
        return cleaned[: max_len - 3] + "..."
    return cleaned


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_text(text: str, max_chars: int) -> List[str]:
    clean = _sanitize_pdf_text(text, max_len=2000)
    if not clean:
        return []
    words = clean.split(" ")
    lines: List[str] = []
    cur = ""
    for w in words:
        if not cur:
            cur = w
        elif len(cur) + 1 + len(w) <= max_chars:
            cur += " " + w
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


class _PdfCanvas:
    def __init__(self) -> None:
        self.pages: List[List[str]] = [[]]
        self.y: float = _TOP_Y

    def _cmds(self) -> List[str]:
        return self.pages[-1]

    def new_page(self) -> None:
        self.pages.append([])
        self.y = _TOP_Y

    def ensure_space(self, needed: float) -> None:
        if self.y - needed < _BOTTOM_Y:
            self.new_page()

    def text(
        self,
        x: float,
        y: float,
        txt: str,
        *,
        font: str = "F1",
        size: float = 9.5,
        color: Tuple[float, float, float] = (0.08, 0.09, 0.11),
    ) -> None:
        safe = _pdf_escape(_sanitize_pdf_text(txt, max_len=300))
        r, g, b = color
        self._cmds().append(
            f"BT /{font} {size:.1f} Tf {r:.3f} {g:.3f} {b:.3f} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({safe}) Tj ET"
        )

    def rect(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        *,
        fill: Optional[Tuple[float, float, float]] = None,
        stroke: Optional[Tuple[float, float, float]] = None,
        line_width: float = 0.7,
    ) -> None:
        parts: List[str] = []
        if fill is not None:
            parts.append(f"{fill[0]:.3f} {fill[1]:.3f} {fill[2]:.3f} rg")
        if stroke is not None:
            parts.append(f"{line_width:.2f} w {stroke[0]:.3f} {stroke[1]:.3f} {stroke[2]:.3f} RG")
        op = "B" if (fill is not None and stroke is not None) else ("f" if fill is not None else "S")
        parts.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re {op}")
        self._cmds().append(" ".join(parts))

    def line(
        self,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        *,
        color: Tuple[float, float, float] = (0.78, 0.82, 0.87),
        width: float = 0.6,
    ) -> None:
        self._cmds().append(
            f"{width:.2f} w {color[0]:.3f} {color[1]:.3f} {color[2]:.3f} RG {x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S"
        )

    def section_heading(self, title: str) -> None:
        self.ensure_space(28.0)
        self.y -= 6.0
        self.text(_MARGIN_L, self.y, title, font="F2", size=11.0, color=(0.08, 0.09, 0.11))
        self.y -= 5.0
        self.line(_MARGIN_L, self.y, _PAGE_W - _MARGIN_R, self.y, color=(0.76, 0.81, 0.86), width=0.8)
        self.y -= 13.0

    def to_bytes(self) -> bytes:
        # Objects:
        # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold,
        # then for each page i: (5 + 2*i) Page, (6 + 2*i) Content stream
        total_pages = len(self.pages)
        page_ids = [5 + 2 * i for i in range(total_pages)]
        objects: List[Tuple[int, bytes]] = []

        objects.append((1, b"<< /Type /Catalog /Pages 2 0 R >>"))
        kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
        objects.append((2, f"<< /Type /Pages /Kids [{kids_str}] /Count {total_pages} >>".encode("ascii")))
        objects.append((3, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"))
        objects.append((4, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"))

        for idx, cmds in enumerate(self.pages):
            p_id = 5 + 2 * idx
            c_id = 6 + 2 * idx
            stream_bytes = ("\n".join(cmds) + "\n").encode("latin-1", errors="replace")
            page_dict = (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {_PAGE_W:.0f} {_PAGE_H:.0f}] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {c_id} 0 R >>"
            ).encode("ascii")
            content_obj = (
                f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
                + stream_bytes
                + b"endstream"
            )
            objects.append((p_id, page_dict))
            objects.append((c_id, content_obj))

        objects.sort(key=lambda item: item[0])
        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets: Dict[int, int] = {}
        for obj_id, body in objects:
            offsets[obj_id] = len(out)
            out.extend(f"{obj_id} 0 obj\n".encode("ascii"))
            out.extend(body)
            out.extend(b"\nendobj\n")

        max_id = max(offsets.keys())
        xref_pos = len(out)
        out.extend(f"xref\n0 {max_id + 1}\n".encode("ascii"))
        out.extend(b"0000000000 65535 f \n")
        for obj_id in range(1, max_id + 1):
            off = offsets[obj_id]
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))

        out.extend(
            (
                f"trailer\n<< /Size {max_id + 1} /Root 1 0 R >>\n"
                f"startxref\n{xref_pos}\n%%EOF\n"
            ).encode("ascii")
        )
        return bytes(out)


def _fmt_num(val: Any, suffix: str = "") -> str:
    if val is None:
        return "--"
    try:
        f = float(val)
        if f.is_integer():
            return f"{int(f)}{suffix}"
        return f"{f:.1f}{suffix}"
    except (TypeError, ValueError):
        return "--"


def generate_clinical_summary_pdf(summary: Dict[str, Any]) -> bytes:
    """Render a 1-2 page clinical resilience summary PDF using built-in Type1 fonts."""
    pdf = _PdfCanvas()

    # Header band
    pdf.rect(_MARGIN_L, pdf.y - 44.0, _CONTENT_W, 50.0, fill=(0.95, 0.97, 0.99), stroke=(0.78, 0.83, 0.88))
    pdf.text(_MARGIN_L + 12.0, pdf.y - 12.0, "PULSE -- Clinical Resilience Summary", font="F2", size=14.0)
    win_days = summary.get("days", 30)
    from_d = summary.get("from_date", "--")
    to_d = summary.get("to_date", "--")
    tz_name = summary.get("timezone", "Europe/London")
    gen_at = summary.get("generated_at", "")
    pdf.text(
        _MARGIN_L + 12.0,
        pdf.y - 28.0,
        f"Window: {win_days} days ({from_d} to {to_d}) | TZ: {tz_name} | Generated: {str(gen_at)[:19]}",
        font="F1",
        size=8.5,
        color=(0.28, 0.34, 0.41),
    )
    pdf.text(
        _MARGIN_L + 12.0,
        pdf.y - 39.0,
        "Non-diagnostic self-monitoring & Garmin biometric correlation record for clinician review.",
        font="F1",
        size=8.0,
        color=(0.35, 0.42, 0.49),
    )
    pdf.y -= 58.0

    # Summary KPI cards (Zero-Streak policy: no streaks, completion %, or missed badges)
    totals = summary.get("totals") or {}
    kpis = [
        ("Check-ins Logged", str(totals.get("checkins_count", 0))),
        ("Episode Days", str(totals.get("episode_days_count", 0))),
        ("High Strain Days", str(totals.get("high_strain_days_count", 0))),
        ("Deload Overrides", str(totals.get("deload_overridden_count", 0))),
    ]
    box_gap = 8.0
    box_w = (_CONTENT_W - 3 * box_gap) / 4.0
    box_h = 38.0
    for idx, (label, val) in enumerate(kpis):
        bx = _MARGIN_L + idx * (box_w + box_gap)
        by = pdf.y - box_h
        pdf.rect(bx, by, box_w, box_h, fill=(0.98, 0.99, 1.0), stroke=(0.82, 0.86, 0.90))
        pdf.text(bx + 8.0, by + 24.0, label, font="F1", size=8.0, color=(0.35, 0.42, 0.49))
        pdf.text(bx + 8.0, by + 9.0, val, font="F2", size=13.0, color=(0.08, 0.09, 0.11))
    pdf.y -= (box_h + 14.0)

    # 72-Hour Pre-Episode vs Baseline Section
    pre_ep = summary.get("pre_episode_analysis") or {}
    status = pre_ep.get("status", "insufficient_data")
    p_cnt = pre_ep.get("pre_episode_days_count", 0)
    b_cnt = pre_ep.get("baseline_days_count", 0)
    e_cnt = pre_ep.get("episode_days_count", 0)
    pdf.section_heading(f"72-Hour Pre-Episode vs. Baseline Pattern (E={e_cnt}, P={p_cnt}, B={b_cnt})")

    if status == "no_episodes":
        pdf.text(
            _MARGIN_L,
            pdf.y,
            "No episode days logged in this period. Baseline resilience patterns are shown below.",
            font="F1",
            size=9.5,
            color=(0.28, 0.34, 0.41),
        )
        pdf.y -= 18.0
    elif status == "insufficient_data":
        pdf.text(
            _MARGIN_L,
            pdf.y,
            f"Insufficient check-in days for 72h comparison (need >= 2 pre-episode days [have {p_cnt}] and >= 3 baseline days [have {b_cnt}]).",
            font="F1",
            size=9.0,
            color=(0.28, 0.34, 0.41),
        )
        pdf.y -= 18.0
    else:
        pre_avgs = pre_ep.get("pre_episode_avg") or {}
        base_avgs = pre_ep.get("baseline_avg") or {}
        deltas = pre_ep.get("deltas") or {}

        # Table header
        col_x = [_MARGIN_L, _MARGIN_L + 210.0, _MARGIN_L + 305.0, _MARGIN_L + 395.0, _MARGIN_L + 465.0]
        pdf.rect(_MARGIN_L, pdf.y - 14.0, _CONTENT_W, 16.0, fill=(0.93, 0.95, 0.97))
        pdf.text(col_x[0] + 4, pdf.y - 10.0, "Metric", font="F2", size=8.5)
        pdf.text(col_x[1], pdf.y - 10.0, "72h Pre-Episode", font="F2", size=8.5)
        pdf.text(col_x[2], pdf.y - 10.0, "Baseline", font="F2", size=8.5)
        pdf.text(col_x[3], pdf.y - 10.0, "Delta", font="F2", size=8.5)
        pdf.y -= 18.0

        rows_spec: List[Tuple[str, str, str]] = [("Composite Pressure Score (6-30)", "pressure_score", "")]
        for m in resilience_constants.RESILIENCE_METRICS:
            rows_spec.append((m["label"], m["key"], "/5"))
        rows_spec.append(("Garmin Overnight HRV", "hrv_overnight", " ms"))
        rows_spec.append(("Garmin Avg Stress", "avg_stress", ""))

        for r_idx, (r_label, r_key, unit) in enumerate(rows_spec):
            pdf.ensure_space(16.0)
            if r_idx % 2 == 1:
                pdf.rect(_MARGIN_L, pdf.y - 12.0, _CONTENT_W, 14.0, fill=(0.97, 0.98, 0.99))
            d_val = deltas.get(r_key)
            d_str = "--" if d_val is None else (f"+{d_val:.1f}{unit}" if float(d_val) > 0 else f"{d_val:.1f}{unit}")
            pdf.text(col_x[0] + 4, pdf.y - 9.0, r_label, font="F1", size=8.5)
            pdf.text(col_x[1], pdf.y - 9.0, _fmt_num(pre_avgs.get(r_key), unit), font="F1", size=8.5)
            pdf.text(col_x[2], pdf.y - 9.0, _fmt_num(base_avgs.get(r_key), unit), font="F1", size=8.5)
            pdf.text(col_x[3], pdf.y - 9.0, d_str, font="F2", size=8.5)
            pdf.y -= 14.0
        pdf.y -= 8.0

    # Top Strain Drivers Section
    drivers = summary.get("top_strain_drivers") or []
    pdf.section_heading("Top Strain Drivers (Days Rated 4-5) & Deload Overrides")
    max_driver = max([int(d.get("high_days_count") or 0) for d in drivers] + [1])
    for drv in drivers:
        pdf.ensure_space(16.0)
        cnt = int(drv.get("high_days_count") or 0)
        label = drv.get("label", drv.get("key", ""))
        pdf.text(_MARGIN_L, pdf.y - 9.0, label, font="F1", size=8.8)
        bar_x = _MARGIN_L + 170.0
        bar_max_w = 240.0
        pdf.rect(bar_x, pdf.y - 10.0, bar_max_w, 8.0, fill=(0.92, 0.94, 0.96))
        if cnt > 0:
            fill_w = max(4.0, (cnt / max_driver) * bar_max_w)
            pdf.rect(bar_x, pdf.y - 10.0, fill_w, 8.0, fill=(0.65, 0.23, 0.20))
        pdf.text(bar_x + bar_max_w + 10.0, pdf.y - 9.0, f"{cnt} day(s)", font="F2", size=8.5)
        pdf.y -= 15.0

    deload_stats = summary.get("deload_stats") or {}
    pdf.ensure_space(18.0)
    pdf.text(
        _MARGIN_L,
        pdf.y - 8.0,
        f"Deload Suggestions: {deload_stats.get('suggested_count', 0)} | Overridden ('Train as Planned'): {deload_stats.get('overridden_count', 0)}",
        font="F1",
        size=8.8,
        color=(0.25, 0.30, 0.36),
    )
    pdf.y -= 20.0

    # Episode Log & Notes Section
    ep_log = summary.get("episode_log") or []
    pdf.section_heading(f"Episode Log & Context Notes ({len(ep_log)})")
    if not ep_log:
        pdf.text(_MARGIN_L, pdf.y, "No episode events logged in this range.", font="F1", size=9.0, color=(0.35, 0.42, 0.49))
        pdf.y -= 16.0
    else:
        for ep in ep_log[:18]:
            d_str = ep.get("date", "--")
            ps = ep.get("pressure_score")
            ps_txt = f"Pressure {ps}/30 ({ep.get('band_label')})" if ps is not None else "No check-in"
            src = "Logged episode" if ep.get("linked_episode_count", 0) > 0 else "Unlogged check-in flag"
            note = ep.get("short_note") or ep.get("episode_notes") or ""
            line_head = f"{d_str} | {src} | {ps_txt}"
            wrapped = _wrap_text(f"{line_head}" + (f" -- Note: {note}" if note else ""), 95)
            pdf.ensure_space(12.0 * max(1, len(wrapped)) + 4.0)
            for w_idx, w_line in enumerate(wrapped):
                pdf.text(_MARGIN_L, pdf.y - 8.0, w_line, font="F2" if w_idx == 0 else "F1", size=8.3)
                pdf.y -= 11.5
            pdf.y -= 2.0

    # Daily Records Table (only rows with check-ins, biometrics, or episodes; cap at 35 most recent for 1-2 page fit)
    series = [r for r in (summary.get("daily_series") or []) if r.get("has_checkin") or r.get("episode_occurred")]
    if series:
        pdf.section_heading("Daily Check-In & Biometric Log")
        cols = [_MARGIN_L, _MARGIN_L + 66.0, _MARGIN_L + 112.0, _MARGIN_L + 178.0, _MARGIN_L + 224.0, _MARGIN_L + 266.0, _MARGIN_L + 308.0, _MARGIN_L + 356.0]
        pdf.rect(_MARGIN_L, pdf.y - 14.0, _CONTENT_W, 16.0, fill=(0.93, 0.95, 0.97))
        headers = ["Date", "Score", "Band", "HRV", "Stress", "Ep.", "Deload", "Note"]
        for hx, htxt in zip(cols, headers):
            pdf.text(hx + 2, pdf.y - 10.0, htxt, font="F2", size=8.0)
        pdf.y -= 16.0

        for idx, row in enumerate(series[-35:]):
            pdf.ensure_space(14.0)
            if idx % 2 == 1:
                pdf.rect(_MARGIN_L, pdf.y - 11.0, _CONTENT_W, 13.0, fill=(0.97, 0.98, 0.99))
            pdf.text(cols[0] + 2, pdf.y - 8.5, str(row.get("date", "--")), font="F1", size=7.8)
            pdf.text(cols[1] + 2, pdf.y - 8.5, f"{row['pressure_score']}/30" if row.get("pressure_score") is not None else "--", font="F1", size=7.8)
            pdf.text(cols[2] + 2, pdf.y - 8.5, str(row.get("band_label") or "--"), font="F1", size=7.8)
            pdf.text(cols[3] + 2, pdf.y - 8.5, _fmt_num(row.get("hrv_overnight")), font="F1", size=7.8)
            pdf.text(cols[4] + 2, pdf.y - 8.5, _fmt_num(row.get("avg_stress")), font="F1", size=7.8)
            pdf.text(cols[5] + 2, pdf.y - 8.5, "Yes" if row.get("episode_occurred") else "No", font="F1", size=7.8)
            pdf.text(cols[6] + 2, pdf.y - 8.5, "Override" if row.get("deload_overridden") else "--", font="F1", size=7.8)
            note_s = _sanitize_pdf_text(row.get("short_note") or "", max_len=32)
            pdf.text(cols[7] + 2, pdf.y - 8.5, note_s, font="F1", size=7.5)
            pdf.y -= 13.0

    # Page footer numbers
    total_p = len(pdf.pages)
    for p_idx, cmds in enumerate(pdf.pages):
        footer_txt = _pdf_escape(f"PULSE Clinical Resilience Summary -- Page {p_idx + 1} of {total_p}")
        cmds.append(
            f"BT /F1 7.5 Tf 0.450 0.500 0.560 rg 1 0 0 1 {_MARGIN_L:.2f} 24.00 Tm ({footer_txt}) Tj ET"
        )

    return pdf.to_bytes()
