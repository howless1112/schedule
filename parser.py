#!/usr/bin/env python3
"""
Парсер расписания занятий Юридического факультета БГУ (дневное отделение).
Скачивает актуальные .xls файлы со страницы https://law.bsu.by/index.php?option=com_content&view=article&id=2350&Itemid=7,
корректно разворачивает горизонтально и вертикально объединенные ячейки (merged_cells)
и сохраняет результат в компактный public/schedule.json.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
from pathlib import Path
import ssl
from typing import Any
from urllib.parse import urljoin
import urllib.request

import requests
import urllib3
import xlrd
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

SCHEDULE_PAGE_URL = (
    "https://law.bsu.by/index.php?option=com_content&view=article&id=2350&Itemid=7"
)
OUTPUT_PATH = Path(__file__).resolve().parent / "public" / "schedule.json"
MINSK_TZ = dt.timezone(dt.timedelta(hours=3))

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
}

# Официальная сетка звонков Юридического факультета БГУ
BELLS: list[dict[str, Any]] = [
    {"n": 1, "s": "08:00", "e": "09:20"},
    {"n": 2, "s": "09:30", "e": "10:50"},
    {"n": 3, "s": "11:00", "e": "12:20"},
    {"n": 4, "s": "12:40", "e": "14:00"},
    {"n": 5, "s": "14:10", "e": "15:30"},
    {"n": 6, "s": "15:50", "e": "17:10"},
    {"n": 7, "s": "17:20", "e": "18:40"},
    {"n": 8, "s": "18:50", "e": "20:10"},
    {"n": 9, "s": "20:20", "e": "21:40"},
]

EXCLUDE_KEYWORDS = (
    "ekz",
    "zachet",
    "obzor",
    "экзам",
    "зачет",
    "зачёт",
    "гэк",
    "обзор",
    "заоч",
    "магистр",
    "второе высшее",
    "zvonkov",
    "звонк",
)

DAY_NAMES = (
    "понедельник",
    "вторник",
    "среда",
    "четверг",
    "пятница",
    "суббота",
    "воскресенье",
)

TIME_RANGE_RE = re.compile(
    r"(?<!\d)(\d{1,2})[.:-](\d{2})\s*[-–—]+\s*(\d{1,2})[.:-](\d{2})(?!\d)"
)
SINGLE_TIME_PREFIX_RE = re.compile(r"^(\d{1,2})[.:](\d{2})\s+")
DATE_STR_RE = re.compile(r"^(\d{1,2})[.,](\d{1,2})(?:[.,](\d{2,4}))?$")

FOOTER_MARKERS = (
    "декан",
    "методист",
    "утверждаю",
    "проректор",
    "начальник уму",
    "клачкова",
    "шидловский",
    "составил",
    "подпис",
)

INLINE_TEACHER_RE = re.compile(
    r"(?:проф\.|доц\.|ст\.?\s*преп\.|ст\.?\s*пр\.|преп\.|пр\.-ст\.|пр\.)\s*[А-ЯЁ][а-яё-]+(?:\s+[А-ЯЁ]\.\s*[А-ЯЁ]\.)?"
)
INLINE_ROOM_RE = re.compile(r"ауд\.?\s*([0-9]+[а-яёa-z]?|\bОП\b)", re.IGNORECASE)
OP_TOKEN_RE = re.compile(r"(?<![а-яёa-z0-9])оп(?![а-яёa-z0-9])", re.IGNORECASE)
DO_TOKEN_RE = re.compile(r"(?<![а-яёa-z0-9])д/о(?![а-яёa-z0-9])|дистанцион", re.IGNORECASE)


_FORCE_URLLIB = False
PROXY_URL = os.environ.get("BSU_PROXY_URL", "").strip()


def create_session() -> requests.Session:
    session = requests.Session()
    retries = Retry(total=1, connect=0, backoff_factor=0.3, status_forcelist=[500, 502, 503, 504])
    adapter = HTTPAdapter(max_retries=retries)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    if PROXY_URL:
        session.proxies.update({"http": PROXY_URL, "https": PROXY_URL})
        print("[parser] Proxy enabled via BSU_PROXY_URL")
    return session


def _fetch_urllib(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
    handlers: list[urllib.request.BaseHandler] = []
    if PROXY_URL.lower().startswith(("http://", "https://")):
        handlers.append(urllib.request.ProxyHandler({"http": PROXY_URL, "https": PROXY_URL}))

    opener = urllib.request.build_opener(*handlers)
    try:
        with opener.open(req, timeout=30) as r:
            return r.read()
    except Exception:
        ctx = ssl._create_unverified_context()
        opener_unverified = urllib.request.build_opener(
            *handlers, urllib.request.HTTPSHandler(context=ctx)
        )
        with opener_unverified.open(req, timeout=30) as r:
            return r.read()


def fetch_bytes(session: requests.Session, url: str) -> bytes:
    """Скачивает ресурс по URL с проверкой SSL, поддержкой прокси и fallback через urllib."""
    global _FORCE_URLLIB
    is_socks_proxy = PROXY_URL.lower().startswith("socks")

    if _FORCE_URLLIB and not is_socks_proxy:
        return _fetch_urllib(url)

    try:
        resp = session.get(url, headers=HEADERS, timeout=(10, 30), verify=True)
        resp.raise_for_status()
        return resp.content
    except requests.exceptions.SSLError:
        urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
        resp = session.get(url, headers=HEADERS, timeout=(10, 30), verify=False)
        resp.raise_for_status()
        return resp.content
    except requests.exceptions.RequestException:
        if is_socks_proxy:
            raise
        _FORCE_URLLIB = True
        return _fetch_urllib(url)


def clean_text(value: Any) -> str:
    """Нормализует текст ячейки, убирая лишние пробелы и переносы."""
    if value is None:
        return ""
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return str(value)
    text = str(value).replace("\xa0", " ").replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def clean_inline(value: Any) -> str:
    """Возвращает однострочный очищенный текст."""
    return re.sub(r"\s+", " ", clean_text(value)).strip()


def normalize_room(value: Any) -> str:
    """Приводит номер аудитории к аккуратному строковому виду (511.0 -> '511')."""
    if value is None or value == "":
        return ""
    if isinstance(value, (int, float)):
        num = float(value)
        if num.is_integer():
            return str(int(num))
        return str(num)
    raw = clean_inline(value)
    if re.fullmatch(r"\d+\.0", raw):
        return raw[:-2]
    return raw


def normalize_time_pair(start_h: str, start_m: str, end_h: str, end_m: str) -> tuple[str, str] | None:
    sh_i, sm_i = int(start_h), int(start_m)
    eh_i, em_i = int(end_h), int(end_m)
    if not (7 <= sh_i <= 22 and 7 <= eh_i <= 23 and 0 <= sm_i <= 59 and 0 <= em_i <= 59):
        return None
    if (sh_i * 60 + sm_i) >= (eh_i * 60 + em_i):
        return None
    return f"{sh_i:02d}:{sm_i:02d}", f"{eh_i:02d}:{em_i:02d}"


def is_footer_or_meta_text(text: str) -> bool:
    """Распознает служебные строки подвала/утверждения (декан, методист и т.п.)."""
    low = clean_inline(text).lower()
    if not low:
        return False
    return any(marker in low for marker in FOOTER_MARKERS)


def is_remote_lesson(subj: str, room: str) -> tuple[bool, bool]:
    """Возвращает (is_remote, is_op) по аудитории 'ОП' или маркерам Д/О / дистанционно."""
    is_op = room.strip().upper() == "ОП" or bool(OP_TOKEN_RE.search(subj))
    is_do = bool(DO_TOKEN_RE.search(subj))
    return (is_op or is_do), is_op


def format_remote_title(subj: str, room: str) -> str:
    """Явно отражает дистанционный формат в названии дисциплины, убирая лишний шум 'ОП'/'Д/О'."""
    is_remote, is_op = is_remote_lesson(subj, room)
    if not is_remote:
        return subj

    cleaned = subj
    if is_op:
        cleaned = re.sub(r"\(\s*оп\s*\)", "", cleaned, flags=re.IGNORECASE)
        cleaned = OP_TOKEN_RE.sub("", cleaned)
    cleaned = re.sub(r"\(\s*уc?ср\s+д/о\s*\)", "(УСР)", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\(\s*д/о\s*\)", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"(?<![а-яёa-z0-9])д/о(?![а-яёa-z0-9])", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,;-")
    if not cleaned:
        cleaned = subj

    if "дистанцион" in cleaned.lower():
        return cleaned
    return f"{cleaned} (дистанционно, ОП)" if is_op else f"{cleaned} (дистанционно)"


def parse_time_range(text: str) -> tuple[str, str] | None:
    cleaned = text.replace("\n", "")
    m = TIME_RANGE_RE.search(cleaned)
    if not m:
        return None
    return normalize_time_pair(m.group(1), m.group(2), m.group(3), m.group(4))


def match_bell_number(start: str, end: str) -> int | None:
    """Сопоставляет время пары с номером звонка БГУ."""
    for b in BELLS:
        if b["s"] == start and b["e"] == end:
            return b["n"]
    # Допуск +-15 минут на нестандартный сдвиг звонка (например, 14:30-15:50)
    sh, sm = map(int, start.split(":"))
    start_min = sh * 60 + sm
    best_n = None
    best_diff = 999
    for b in BELLS:
        bh, bm = map(int, b["s"].split(":"))
        diff = abs((bh * 60 + bm) - start_min)
        if diff <= 20 and diff < best_diff:
            best_diff = diff
            best_n = b["n"]
    return best_n


def discover_schedule_links(page_html: str) -> list[dict[str, Any]]:
    """Находит ссылки на .xls файлы расписания дневного отделения 1–4 курсов."""
    soup = BeautifulSoup(page_html, "html.parser")
    found: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        text = clean_inline(a.get_text(" ", strip=True))
        href_low = href.lower()
        text_low = text.lower()

        if not href_low.endswith(".xls"):
            continue
        if any(bad in href_low or bad in text_low for bad in EXCLUDE_KEYWORDS):
            continue
        if "raspisanie" not in href_low and "расписание" not in text_low:
            continue

        # Извлекаем номер курса из href или текста ссылки
        m_course = re.search(r"(?:raspisanie[_-]|^|\D)([1-4])(?:[_-]|(?:\s*курс))", href_low)
        if not m_course:
            m_course = re.search(r"([1-4])\s*курс", text_low)
        if not m_course:
            continue

        course = int(m_course.group(1))
        full_url = urljoin(SCHEDULE_PAGE_URL, href)
        if full_url in seen_urls:
            continue
        seen_urls.add(full_url)

        found.append(
            {
                "course": course,
                "url": full_url,
                "label": text,
                "filename": href.rsplit("/", 1)[-1],
            }
        )

    found.sort(key=lambda item: (item["course"], item["filename"]))
    return found


def parse_stream_specialties(header_text: str, fallback_filename: str) -> tuple[dict[int, str], str]:
    """
    Разбирает заголовок потока (например:
    '5 поток Правовед. после ССУЗ (гр.14)\\n7 поток Политология (гр.17)')
    и возвращает маппинг {номер_группы: специальность} + дефолтную специальность блока.
    """
    fn_low = fallback_filename.lower()
    default_spec = "Правоведение" if "pravo" in fn_low else "Экономическое право / Политология"
    group_specs: dict[int, str] = {}

    for line in clean_text(header_text).split("\n"):
        low = line.lower()
        if "эконом" in low:
            spec = "Экономическое право"
        elif "политолог" in low:
            spec = "Политология"
        elif "ссуз" in low:
            spec = "Правоведение (ССУЗ)"
        elif "правов" in low:
            spec = "Правоведение"
        else:
            spec = default_spec

        # Ищем номера групп в скобках вроде (гр.1,2,3) или (гр. 13, 14)
        for m in re.finditer(r"гр\.?\s*([0-9,\s–-]+)", low):
            nums = re.findall(r"\d+", m.group(1))
            for n_str in nums:
                g_num = int(n_str)
                if 1 <= g_num <= 50:
                    group_specs[g_num] = spec

        if not group_specs:
            default_spec = spec

    if group_specs:
        # Если в блоке одна специальность, обновляем default_spec
        unique_specs = list(dict.fromkeys(group_specs.values()))
        if len(unique_specs) == 1:
            default_spec = unique_specs[0]

    return group_specs, default_spec


def build_merged_map(sheet: xlrd.sheet.Sheet) -> dict[tuple[int, int], tuple[int, int, int, int]]:
    """Строит карту (r, c) -> (rlo, rhi, clo, chi) для быстрого разрешения объединенных ячеек."""
    merged: dict[tuple[int, int], tuple[int, int, int, int]] = {}
    for rlo, rhi, clo, chi in sheet.merged_cells:
        for r in range(rlo, rhi):
            for c in range(clo, chi):
                merged[r, c] = (rlo, rhi, clo, chi)
    return merged


def get_merged_cell(
    sheet: xlrd.sheet.Sheet,
    merged_map: dict[tuple[int, int], tuple[int, int, int, int]],
    r: int,
    c: int,
) -> tuple[Any, int, tuple[int, int, int, int]]:
    """Возвращает (значение, cell_type, (rlo, rhi, clo, chi)) с учетом merged_cells."""
    if c < 0 or c >= sheet.ncols or r < 0 or r >= sheet.nrows:
        return "", xlrd.XL_CELL_EMPTY, (r, r + 1, c, c + 1)
    bounds = merged_map.get((r, c), (r, r + 1, c, c + 1))
    rlo, _, clo, _ = bounds
    return sheet.cell_value(rlo, clo), sheet.cell_type(rlo, clo), bounds


def parse_excel_date(
    val: Any,
    ctype: int,
    datemode: int,
    fallback_year: int,
) -> dt.date | None:
    """Преобразует дату из ячейки Excel (число или строка) в datetime.date."""
    if ctype == xlrd.XL_CELL_DATE:
        try:
            return xlrd.xldate_as_datetime(val, datemode).date()
        except Exception:
            return None
    if ctype == xlrd.XL_CELL_NUMBER and isinstance(val, (int, float)) and val > 30000:
        try:
            return xlrd.xldate_as_datetime(val, datemode).date()
        except Exception:
            return None
    text = clean_inline(val)
    if not text:
        return None
    m = DATE_STR_RE.match(text)
    if m:
        day = int(m.group(1))
        month = int(m.group(2))
        yr_str = m.group(3)
        year = fallback_year
        if yr_str:
            year = int(yr_str)
            if year < 100:
                year += 2000
        try:
            return dt.date(year, month, day)
        except ValueError:
            return None
    return None


def classify_lesson(
    subj_text: str,
    is_vert_merged: bool,
    is_bold: bool,
    group_count_in_block: int,
    is_stream_wide: bool = False,
    room: str = "",
) -> tuple[str, bool]:
    """
    Определяет тип занятия ('lecture', 'seminar', 'credit', 'ksr', 'consult', 'event', 'sport')
    и флаг отмены пары (True если 'не будет' / 'н/б' / 'отмен').
    """
    low = subj_text.lower()
    cancelled = any(
        marker in low
        for marker in ("не будет", "н/б", "отменен", "отмена")
    )

    if "кураторск" in low or "информационный час" in low:
        return "event", cancelled
    if "физическая культура" in low or "физкультура" in low or "физ.культура" in low:
        return "sport", cancelled
    if any(k in low for k in ("зачёт", "зачет", "экзамен", "диф.зачет", "дифф.зачет")):
        return "credit", cancelled
    if any(k in low for k in ("консультац", "конс.")):
        return "consult", cancelled
    if any(k in low for k in ("кср", "уср", "управляемая самостоятельная")):
        return "ksr", cancelled
    if any(k in low for k in ("семинар", "практ.", "практич", "лаб.")):
        return "seminar", cancelled
    if "лекц" in low:
        return "lecture", cancelled

    # Общепоточная пара без номера группы в дистанционном формате (ОП / Д/О) — это лекция
    if is_stream_wide and (is_remote_lesson(subj_text, room)[0] or is_vert_merged):
        return "lecture", cancelled

    # Горизонтально/вертикально объединенные ячейки на весь поток или жирный шрифт — это лекции
    if is_vert_merged:
        return "lecture", cancelled
    if is_bold and group_count_in_block > 1:
        return "lecture", cancelled

    return "seminar", cancelled


def parse_inline_metadata(
    line_text: str,
    fallback_teacher: str,
    fallback_room: str,
) -> tuple[str, str, str, list[int] | None]:
    """
    Извлекает из встроенной строки (например '3 гр. Юридическая этика семинар ОП доц. Орехова Е.П.')
    очищенное название предмета, преподавателя, аудиторию и список целевых групп.
    """
    cleaned = clean_inline(line_text)
    target_groups: list[int] | None = None
    grp_matches = re.findall(r"(\d+(?:\s*,\s*\d+)*)\s*гр\.?", cleaned.lower())
    if grp_matches:
        parsed_nums = [int(x) for chunk in grp_matches for x in re.findall(r"\d+", chunk)]
        valid_nums = [g for g in parsed_nums if 1 <= g <= 50]
        if valid_nums:
            target_groups = valid_nums

    room_out = fallback_room
    if not room_out:
        m_room = INLINE_ROOM_RE.search(cleaned)
        if m_room:
            room_out = normalize_room(m_room.group(1))
            cleaned = (cleaned[:m_room.start()] + " " + cleaned[m_room.end():]).strip()
        elif OP_TOKEN_RE.search(cleaned):
            room_out = "ОП"

    teacher_out = fallback_teacher
    if not teacher_out:
        m_teacher = INLINE_TEACHER_RE.search(cleaned)
        if m_teacher:
            teacher_out = clean_inline(m_teacher.group(0))
            cleaned = (cleaned[:m_teacher.start()] + " " + cleaned[m_teacher.end():]).strip()

    cleaned = re.sub(r"^\s*\d+(?:\s*,\s*\d+)*\s*гр\.?\s*", "", cleaned, flags=re.IGNORECASE)
    if room_out or teacher_out:
        cleaned = re.sub(
            r"(?<![а-яёa-z0-9])(семинар|лекция)(?![а-яёa-z0-9])",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,;-")
    if not cleaned:
        cleaned = clean_inline(line_text)

    cleaned = format_remote_title(cleaned, room_out)
    return cleaned, teacher_out, room_out, target_groups


def find_stream_blocks(sheet: xlrd.sheet.Sheet) -> list[dict[str, Any]]:
    """Находит все горизонтальные блоки расписания (потоки) на листе."""
    blocks: list[dict[str, Any]] = []
    seen_cols: set[int] = set()

    for r in range(min(10, sheet.nrows)):
        for c in range(sheet.ncols):
            val = clean_inline(sheet.cell_value(r, c)).lower()
            if val == "дни" and c not in seen_cols:
                seen_cols.add(c)
                # Определяем точные колонки блока по строке заголовка
                col_map = {
                    "day": c,
                    "time": c + 1,
                    "date": c + 2,
                    "group": c + 3,
                    "subj": c + 4,
                    "teacher": c + 5,
                    "room": c + 6,
                    "link": c + 7,
                }
                for offset in range(1, min(9, sheet.ncols - c)):
                    h = clean_inline(sheet.cell_value(r, c + offset)).lower()
                    if "время" in h:
                        col_map["time"] = c + offset
                    elif "дата" in h:
                        col_map["date"] = c + offset
                    elif "групп" in h:
                        col_map["group"] = c + offset
                    elif "препод" in h:
                        col_map["teacher"] = c + offset
                    elif "ауд" in h:
                        col_map["room"] = c + offset
                    elif "ссыл" in h:
                        col_map["link"] = c + offset

                header_text = clean_text(sheet.cell_value(r, col_map["subj"]))
                # Ищем начало строк данных (после подзаголовка 'Название дисциплины')
                start_row = r + 1
                if start_row < sheet.nrows:
                    sub = clean_inline(sheet.cell_value(start_row, col_map["subj"])).lower()
                    if "название" in sub or "дисциплин" in sub:
                        start_row += 1

                blocks.append(
                    {
                        "header_row": r,
                        "start_row": start_row,
                        "header_text": header_text,
                        "cols": col_map,
                    }
                )

    blocks.sort(key=lambda b: b["cols"]["day"])
    return blocks


def parse_workbook(
    course: int,
    file_info: dict[str, Any],
    content: bytes,
    min_date: dt.date,
    max_date: dt.date,
    today: dt.date,
    groups_meta: dict[str, dict[str, Any]],
    schedules: dict[str, dict[str, list[dict[str, Any]]]],
    seen_keys: set[tuple[str, str, str, str]],
) -> None:
    """Парсит все листы одного .xls файла курса."""
    wb = xlrd.open_workbook(file_contents=content, formatting_info=True)

    for sheet in wb.sheets():
        blocks = find_stream_blocks(sheet)
        if not blocks:
            continue
        merged_map = build_merged_map(sheet)

        for block in blocks:
            cols = block["cols"]
            c_day = cols["day"]
            c_time = cols["time"]
            c_date = cols["date"]
            c_group = cols["group"]
            c_subj = cols["subj"]
            c_teacher = cols["teacher"]
            c_room = cols["room"]
            c_link = cols["link"]

            group_specs, default_spec = parse_stream_specialties(
                block["header_text"], file_info["filename"]
            )

            # Берем группы из заголовка потока; сканируем колонку только как fallback
            block_groups: set[int] = set(group_specs.keys())
            if not block_groups:
                for r in range(block["start_row"], sheet.nrows):
                    g_val, g_type, _ = get_merged_cell(sheet, merged_map, r, c_group)
                    if g_type == xlrd.XL_CELL_NUMBER:
                        g_num = int(round(float(g_val)))
                        if 1 <= g_num <= 50:
                            block_groups.add(g_num)
                    elif isinstance(g_val, str) and g_val.strip().isdigit():
                        g_num = int(g_val.strip())
                        if 1 <= g_num <= 50:
                            block_groups.add(g_num)

            sorted_block_groups = sorted(block_groups)
            if not sorted_block_groups:
                continue

            # Регистрируем метаданные групп курса
            for g_num in sorted_block_groups:
                gid = f"{course}-{g_num}"
                if gid not in groups_meta:
                    groups_meta[gid] = {
                        "id": gid,
                        "number": g_num,
                        "specialty": group_specs.get(g_num, default_spec),
                    }

            current_date: dt.date | None = None
            last_slot_time: tuple[str, str] | None = None

            for r in range(block["start_row"], sheet.nrows):
                day_val, _, _ = get_merged_cell(sheet, merged_map, r, c_day)
                day_low = clean_inline(day_val).lower()

                date_val, date_type, date_bounds = get_merged_cell(sheet, merged_map, r, c_date)
                if date_val != "":
                    parsed_d = parse_excel_date(date_val, date_type, wb.datemode, today.year)
                    if parsed_d is not None:
                        if parsed_d != current_date:
                            current_date = parsed_d
                            last_slot_time = None
                elif day_low in DAY_NAMES and r == merged_map.get((r, c_day), (r,))[0]:
                    # Новый день без даты -> сбрасываем текущую дату, чтобы не приклеить к прошлому дню
                    current_date = None
                    last_slot_time = None

                if current_date is None or not (min_date <= current_date <= max_date):
                    continue

                # Время пары (может быть объединено вертикально на все группы слота)
                time_val, _, _ = get_merged_cell(sheet, merged_map, r, c_time)
                slot_time = parse_time_range(clean_text(time_val)) if time_val != "" else None
                if slot_time is not None:
                    last_slot_time = slot_time
                elif last_slot_time is not None:
                    # Если время в ячейке не указано, но строка принадлежит текущей группе слота
                    slot_time = last_slot_time

                # Предмет
                subj_val, _, subj_bounds = get_merged_cell(sheet, merged_map, r, c_subj)
                subj_text = clean_text(subj_val)
                if not subj_text:
                    continue

                subj_rlo, subj_rhi, subj_clo, subj_chi = subj_bounds
                if subj_clo <= c_day or is_footer_or_meta_text(subj_text):
                    low_subj = subj_text.lower()
                    if "декан" in low_subj or "методист" in low_subj:
                        break
                    continue

                is_vert_merged = (subj_rhi - subj_rlo) >= 2

                # Если ячейка объединена горизонтально на колонки преподавателя/аудитории,
                # не дублируем название предмета в teacher/room
                teacher_val, _, t_bounds = get_merged_cell(sheet, merged_map, r, c_teacher)
                teacher = "" if t_bounds == subj_bounds else clean_inline(teacher_val)

                room_val, _, r_bounds = get_merged_cell(sheet, merged_map, r, c_room)
                room = "" if r_bounds == subj_bounds else normalize_room(room_val)

                link = ""
                if c_link < sheet.ncols:
                    link_val, _, l_bounds = get_merged_cell(sheet, merged_map, r, c_link)
                    if l_bounds != subj_bounds:
                        link_cand = clean_inline(link_val)
                        if link_cand.startswith(("http://", "https://")):
                            link = link_cand
                    if not link and hasattr(sheet, "hyperlink_map"):
                        hl = sheet.hyperlink_map.get((r, c_link)) or sheet.hyperlink_map.get(
                            (subj_rlo, subj_clo)
                        )
                        if hl and getattr(hl, "url_or_path", "").startswith(("http://", "https://")):
                            link = hl.url_or_path

                # Проверяем жирность шрифта для определения лекции
                is_bold = False
                try:
                    xf = wb.xf_list[sheet.cell_xf_index(subj_rlo, subj_clo)]
                    is_bold = bool(wb.font_list[xf.font_index].bold)
                except Exception:
                    is_bold = False

                # Группа в текущей строке
                g_val, g_type, _ = get_merged_cell(sheet, merged_map, r, c_group)
                row_group: int | None = None
                if g_type == xlrd.XL_CELL_NUMBER:
                    g_int = int(round(float(g_val)))
                    if 1 <= g_int <= 50:
                        row_group = g_int
                elif isinstance(g_val, str) and g_val.strip().isdigit():
                    g_int = int(g_val.strip())
                    if 1 <= g_int <= 50:
                        row_group = g_int

                date_iso = current_date.isoformat()
                has_inline_times = bool(TIME_RANGE_RE.search(subj_text))

                # Вариант 1: строка без номера группы ИЛИ составная многострочная ячейка со встроенным временем
                if row_group is None or has_inline_times:
                    if r != subj_rlo:
                        continue

                    cell_groups_set: set[int] = set()
                    for rr in range(subj_rlo, subj_rhi):
                        cg_val, cg_type, _ = get_merged_cell(sheet, merged_map, rr, c_group)
                        cg_num: int | None = None
                        if cg_type == xlrd.XL_CELL_NUMBER:
                            cand = int(round(float(cg_val)))
                            if 1 <= cand <= 50:
                                cg_num = cand
                        elif isinstance(cg_val, str) and cg_val.strip().isdigit():
                            cand = int(cg_val.strip())
                            if 1 <= cand <= 50:
                                cg_num = cand
                        if cg_num is not None and (not block_groups or cg_num in block_groups):
                            cell_groups_set.add(cg_num)
                    cell_groups = sorted(cell_groups_set) if cell_groups_set else sorted_block_groups

                    subj_lines = [
                        ln for ln in subj_text.split("\n")
                        if ln.strip() and not is_footer_or_meta_text(ln)
                    ]
                    is_single_line = len(subj_lines) == 1

                    for raw_line in subj_lines:
                        ranges = list(TIME_RANGE_RE.finditer(raw_line))
                        if ranges:
                            tail = raw_line[ranges[-1].end():].strip(" ,;-") or raw_line
                            subj_out, t_out, r_out, target_groups = parse_inline_metadata(
                                tail, teacher, room
                            )
                            ltype, cancelled = classify_lesson(
                                tail,
                                False,
                                is_bold and not target_groups and is_single_line,
                                len(cell_groups),
                                is_stream_wide=(target_groups is None),
                                room=r_out,
                            )
                            targets = (
                                [g for g in target_groups if (not block_groups or g in block_groups)]
                                if target_groups
                                else cell_groups
                            )
                            for m in ranges:
                                pair = normalize_time_pair(
                                    m.group(1), m.group(2), m.group(3), m.group(4)
                                )
                                if not pair:
                                    continue
                                s_t, e_t = pair
                                entry = {
                                    "n": match_bell_number(s_t, e_t),
                                    "s": s_t,
                                    "e": e_t,
                                    "subj": subj_out,
                                    "type": ltype,
                                    "t": t_out,
                                    "r": r_out,
                                    "url": link,
                                    "c": cancelled,
                                }
                                for g_num in targets:
                                    _add_lesson(
                                        f"{course}-{g_num}",
                                        date_iso,
                                        entry,
                                        schedules,
                                        seen_keys,
                                    )
                        elif slot_time is not None:
                            subj_out, t_out, r_out, target_groups = parse_inline_metadata(
                                raw_line, teacher, room
                            )
                            ltype, cancelled = classify_lesson(
                                raw_line,
                                is_vert_merged and is_single_line,
                                is_bold and is_single_line,
                                len(cell_groups),
                                is_stream_wide=(row_group is None and target_groups is None),
                                room=r_out,
                            )
                            targets = (
                                [g for g in target_groups if (not block_groups or g in block_groups)]
                                if target_groups
                                else cell_groups
                            )
                            s_t, e_t = slot_time
                            entry = {
                                "n": match_bell_number(s_t, e_t),
                                "s": s_t,
                                "e": e_t,
                                "subj": subj_out,
                                "type": ltype,
                                "t": t_out,
                                "r": r_out,
                                "url": link,
                                "c": cancelled,
                            }
                            for g_num in targets:
                                _add_lesson(
                                    f"{course}-{g_num}",
                                    date_iso,
                                    entry,
                                    schedules,
                                    seen_keys,
                                )
                    continue

                # Вариант 2: обычная строка конкретной группы (или строка внутри общей вертикальной лекции)
                subj_inline = clean_inline(subj_text)
                effective_time = slot_time

                # Иногда время прописано прямо в начале текста предмета (например '20.20 ...' или '14.30-15.50 ...')
                inline_pair = parse_time_range(subj_inline)
                if inline_pair and not effective_time:
                    effective_time = inline_pair
                elif not effective_time:
                    m_single = SINGLE_TIME_PREFIX_RE.match(subj_inline)
                    if m_single:
                        sh_i, sm_i = int(m_single.group(1)), int(m_single.group(2))
                        end_dt = dt.datetime(2026, 1, 1, sh_i, sm_i) + dt.timedelta(minutes=80)
                        effective_time = (
                            f"{sh_i:02d}:{sm_i:02d}",
                            end_dt.strftime("%H:%M"),
                        )

                if not effective_time:
                    continue

                s_t, e_t = effective_time
                ltype, cancelled = classify_lesson(
                    subj_inline,
                    is_vert_merged,
                    is_bold,
                    len(sorted_block_groups),
                    is_stream_wide=False,
                    room=room,
                )
                subj_out = format_remote_title(subj_inline, room)

                entry = {
                    "n": match_bell_number(s_t, e_t),
                    "s": s_t,
                    "e": e_t,
                    "subj": subj_out,
                    "type": ltype,
                    "t": teacher,
                    "r": room,
                    "url": link,
                    "c": cancelled,
                }
                _add_lesson(f"{course}-{row_group}", date_iso, entry, schedules, seen_keys)


def _add_lesson(
    gid: str,
    date_iso: str,
    raw_entry: dict[str, Any],
    schedules: dict[str, dict[str, list[dict[str, Any]]]],
    seen_keys: set[tuple[str, str, str, str]],
) -> None:
    """Добавляет пару с дедупликацией и компактным набором полей."""
    dedup_key = (gid, date_iso, raw_entry["s"], raw_entry["subj"].lower())
    if dedup_key in seen_keys:
        return
    seen_keys.add(dedup_key)

    compact: dict[str, Any] = {
        "n": raw_entry["n"],
        "s": raw_entry["s"],
        "e": raw_entry["e"],
        "subj": raw_entry["subj"],
        "type": raw_entry["type"],
        "t": raw_entry["t"],
        "r": raw_entry["r"],
    }
    if raw_entry.get("url"):
        compact["url"] = raw_entry["url"]
    if raw_entry.get("c"):
        compact["c"] = True

    schedules.setdefault(gid, {}).setdefault(date_iso, []).append(compact)


def main() -> int:
    now_minsk = dt.datetime.now(MINSK_TZ)
    today = now_minsk.date()
    min_date = today - dt.timedelta(days=28)
    max_date = today + dt.timedelta(days=60)

    session = create_session()
    print(f"[parser] Fetching schedule index: {SCHEDULE_PAGE_URL}")
    page_html = fetch_bytes(session, SCHEDULE_PAGE_URL).decode("utf-8", "ignore")
    links = discover_schedule_links(page_html)

    if not links:
        print("[parser] ERROR: No daytime .xls schedule links found!", file=sys.stderr)
        return 1

    print(f"[parser] Found {len(links)} schedule files:")
    for item in links:
        print(f"  - Course {item['course']}: {item['filename']} ({item['label']})")

    courses_groups: dict[str, dict[str, dict[str, Any]]] = {"1": {}, "2": {}, "3": {}, "4": {}}
    schedules: dict[str, dict[str, list[dict[str, Any]]]] = {}
    seen_keys: set[tuple[str, str, str, str]] = set()

    for item in links:
        course = item["course"]
        print(f"[parser] Downloading & parsing {item['filename']}...")
        xls_bytes = fetch_bytes(session, item["url"])
        parse_workbook(
            course=course,
            file_info=item,
            content=xls_bytes,
            min_date=min_date,
            max_date=max_date,
            today=today,
            groups_meta=courses_groups[str(course)],
            schedules=schedules,
            seen_keys=seen_keys,
        )

    # Сортируем группы внутри курсов и пары внутри каждого дня
    courses_out: dict[str, list[dict[str, Any]]] = {}
    for c_key, g_map in courses_groups.items():
        courses_out[c_key] = sorted(g_map.values(), key=lambda g: g["number"])

    for gid, day_map in schedules.items():
        for date_iso, lessons in day_map.items():
            lessons.sort(key=lambda x: (x["s"], x["e"], x["subj"]))

    total_lessons = sum(
        len(lessons)
        for day_map in schedules.values()
        for lessons in day_map.values()
    )
    total_groups = sum(len(g_list) for g_list in courses_out.values())

    if total_lessons == 0 or total_groups == 0:
        print("[parser] ERROR: Parsed 0 lessons or 0 groups!", file=sys.stderr)
        return 1

    payload = {
        "meta": {
            "updatedAt": now_minsk.isoformat(timespec="seconds"),
            "sourceUrl": SCHEDULE_PAGE_URL,
            "timezone": "Europe/Minsk",
            "bells": BELLS,
        },
        "courses": courses_out,
        "schedules": schedules,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = OUTPUT_PATH.stat().st_size / 1024
    print(
        f"[parser] Done! Groups: {total_groups}, Lessons: {total_lessons}, "
        f"Output: {OUTPUT_PATH} ({size_kb:.1f} KB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
