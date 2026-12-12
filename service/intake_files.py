"""Validate quarterly evidence and insert it within the task transaction."""
import base64
import hashlib
import io
import re
import uuid
import zipfile
from store import require, Problem

LIMIT = 8 * 1024 * 1024
BODY_LIMIT = 4 * ((LIMIT + 2) // 3) + 100000

def stage(con, actor, upload):
    if upload is None:
        return []
    require(isinstance(upload, dict), "原件格式错误")
    name, raw = upload.get("name"), upload.get("base64")
    require(isinstance(name, str) and re.fullmatch(r'[^/\\:*?"<>|\x00-\x1f\u202a-\u202e]{1,160}\.(pdf|jpg|jpeg|png|xlsx)', name, re.I), "请上传 PDF、XLSX、PNG 或 JPG 原件")
    require(isinstance(raw, str) and 0 < len(raw) <= BODY_LIMIT, "原件不可为空或超过 8 MB")
    try:
        content = base64.b64decode(raw, validate=True)
    except ValueError as exc:
        raise Problem(400, "原件编码错误") from exc
    require(0 < len(content) <= LIMIT, "原件不可为空或超过 8 MB")
    ext = name.split(".")[-1].lower()
    if ext == "xlsx":
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                entries = z.infolist()
                require(len(entries) < 4096 and sum(i.file_size for i in entries) <= 64*1024**2, "工作簿过大")
                require({"[Content_Types].xml","xl/workbook.xml"} <= set(z.namelist()), "工作簿格式错误")
                for i in entries:
                    require(not i.flag_bits & 1 and not re.search(r'(^/|\\|\.\./|vbaProject|externalLinks/|embeddings/|activeX/)', i.filename, re.I), "工作簿含不支持的内容")
        except (zipfile.BadZipFile, UnicodeError) as exc:
            raise Problem(400, "工作簿格式错误") from exc
    else:
        magic = {"pdf": b"%PDF-", "png": b"\x89PNG\r\n\x1a\n", "jpeg": b"\xff\xd8\xff", "jpg": b"\xff\xd8\xff"}
        require(content.startswith(magic[ext]), "原件格式与扩展名不符")
    key = uuid.uuid4().hex
    con.execute("insert into files values(?,?,?,?,?)", (key, actor, name, "application/octet-stream", content))
    return [dict(id=key, name=name, size=len(content), sha256=hashlib.sha256(content).hexdigest())]
