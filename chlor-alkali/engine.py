# 氯碱能源化工数据集 · 仅在当前标签页执行。使用内置示例数据。
import os, io, csv, json, math, sqlite3, random, hashlib, statistics
from datetime import date, datetime, timedelta
from typing import Optional, List, Dict, Any
import re, base64, zipfile, sys, inspect
from xml.sax.saxutils import escape as xml_escape
from urllib.parse import unquote, urlsplit, parse_qsl
HERE = '.'

class HTTPException(Exception):

    def __init__(self, status_code, detail):
        super().__init__(detail)

class UploadFile:

    def __init__(self, entry):
        self.filename = entry['name']
        self.data = base64.b64decode(entry['b64'])

    async def read(self):
        return self.data

def Response(content, **kw):
    return dict(b64=base64.b64encode(content).decode('ascii'), mime=kw.get('media_type', ''))

def Body(value):
    return value
File = Body
routes = []

class LocalRoutes:

    def __init__(self, method):
        self.method = method

    def __call__(self, path):

        def register(fn):
            pattern = re.sub('{(\\w+)}', lambda m: '(?P<' + m[1] + '>[^/]+)', path.replace('.xlsx', '\\.xlsx'))
            routes.append((self.method, re.compile(pattern), fn))
            return fn
        return register

class app:
    get = LocalRoutes('GET')
    post = LocalRoutes('POST')
DATA = os.path.join(HERE, 'data')
STATIC = os.path.join(HERE, 'static')
os.makedirs(DATA, exist_ok=True)
DB_PATH = os.path.join(DATA, 'workbench.db')
TODAY = date.today()
TODAY_S = TODAY.isoformat()

def _today() -> date:
    return date.today()

def D(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()

def now_s(offset_hours: float=0) -> str:
    return (datetime.now() + timedelta(hours=offset_hours)).strftime('%Y-%m-%d %H:%M')

def get_db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con
SCHEMA = '\nCREATE TABLE IF NOT EXISTS areas(code TEXT PRIMARY KEY, name TEXT, static_level INTEGER, note TEXT,\n  x REAL, z REAL, w REAL, d REAL, h REAL);\nCREATE TABLE IF NOT EXISTS devices(code TEXT PRIMARY KEY, name TEXT, tag TEXT, category TEXT, sub TEXT, model TEXT,\n  maker TEXT, serial TEXT, install_date TEXT, area TEXT, is_special INTEGER, is_major INTEGER, is_chlorine INTEGER,\n  level TEXT, status TEXT, health INTEGER, last_inspect TEXT, next_inspect TEXT, inspect_cycle_days INTEGER,\n  run_hours REAL, seal_limit REAL, seal_hours REAL, spare_name TEXT, spare_stock INTEGER, spare_safe INTEGER,\n  stages TEXT, defects_open INTEGER, defects_total INTEGER, defect_note TEXT);\nCREATE TABLE IF NOT EXISTS instruments(tag TEXT PRIMARY KEY, name TEXT, type TEXT, area TEXT, loop TEXT, system TEXT,\n  range_low REAL, range_high REAL, alarm_hi REAL, alarm_lo REAL, interlock INTEGER, sil TEXT, is_strong INTEGER,\n  cal_cycle_months INTEGER, last_cal TEXT, next_cal TEXT, cert_no TEXT, status TEXT, bypass_until TEXT, bypass_approved TEXT);\nCREATE TABLE IF NOT EXISTS sif_loops(loop_id TEXT PRIMARY KEY, desc TEXT, sil TEXT, area TEXT, sensor TEXT, logic TEXT,\n  final TEXT, test_cycle_days INTEGER, last_test TEXT, next_test TEXT, status TEXT, bypass_until TEXT,\n  bypass_approved TEXT, change_id TEXT);\nCREATE TABLE IF NOT EXISTS gds(tag TEXT PRIMARY KEY, medium TEXT, area TEXT, setpoint TEXT, interlock TEXT,\n  last_cal TEXT, next_cal TEXT, status TEXT, fault_since TEXT);\nCREATE TABLE IF NOT EXISTS changes(id TEXT PRIMARY KEY, title TEXT, type TEXT, obj TEXT, applicant TEXT,\n  risk_level TEXT, created TEXT, status TEXT, nodes TEXT, impacts TEXT);\nCREATE TABLE IF NOT EXISTS redlines(id INTEGER PRIMARY KEY, clause TEXT, title TEXT, mode TEXT, triggered INTEGER,\n  judged INTEGER, evidence TEXT, action TEXT);\nCREATE TABLE IF NOT EXISTS duties(id INTEGER PRIMARY KEY, role TEXT, item TEXT, cycle TEXT, last_done TEXT, due TEXT,\n  status TEXT, evidence TEXT);\nCREATE TABLE IF NOT EXISTS major_docs(seq INTEGER PRIMARY KEY, item TEXT, has INTEGER, updated TEXT);\nCREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, date TEXT, shift TEXT, power_kwh REAL, water_m3 REAL,\n  steam_t REAL, salt_t REAL, output_t REAL, current_eff REAL, cell_voltage REAL, load_pct REAL, note TEXT, status TEXT);\nCREATE TABLE IF NOT EXISTS alerts(uid TEXT PRIMARY KEY, ts TEXT, level TEXT, dim TEXT, area TEXT, title TEXT,\n  detail TEXT, causes TEXT, basis TEXT, steps TEXT, status TEXT, feedback TEXT, assignee TEXT, sort_order INTEGER);\nCREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY, value TEXT);\nCREATE TABLE IF NOT EXISTS import_log(id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, filename TEXT, total INTEGER,\n  ok INTEGER, failed INTEGER, report TEXT);\nCREATE TABLE IF NOT EXISTS redline_demo(id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT);\nCREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, actor TEXT, action TEXT,\n  target TEXT, detail TEXT);\n'

def cfg_get(con, key, default=''):
    r = con.execute('SELECT value FROM config WHERE key=?', (key,)).fetchone()
    return r['value'] if r and r['value'] is not None else default

def cfg_set(con, key, value):
    con.execute('INSERT INTO config(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, str(value)))
DEFAULT_CONFIG = {'plant_model_url': '', 'org_name': '氯碱化工 · 示例企业', 'dcs_protocol': '只读演示'}
STAGE_NAMES = ['选型·设计', '采购·到货验收', '安装·竣工', '试车·投用', '运行·巡检·润滑', '检验·检测', '维修·改造', '停用·报废']
STAGE_EVIDENCE = ['设计文件、材质选型、风险分析结论', '合格证、质量证明书、监检证书', '安装记录、焊接/试压记录、竣工图', '联动试车记录、开车前安全审查（PSSR）', '巡检记录、润滑台账、状态监测', '定期检验报告、安全阀校验报告', '维修工单、备件更换、变更单', '停用/封存审批、报废销账']

def _stages(done_upto: int, dates: List[str], last_inspect: str, missing: Optional[List[int]]=None):
    missing = missing or []
    out = []
    for i in range(8):
        done = i <= done_upto and i not in missing
        out.append({'idx': i, 'name': STAGE_NAMES[i], 'evidence': STAGE_EVIDENCE[i], 'done': bool(done), 'date': dates[i] if done and i < len(dates) else ''})
    return json.dumps(out, ensure_ascii=False)

def seed(con):
    random.seed(7)
    areas = [('DJ', '电解厂房', 1, '重点监管危险工艺 · 离子膜电解', 0, 0, 14, 8, 6.0), ('CL', '氯气处理', 2, '涉氯 · 氯气冷却/干燥/压缩', 17, 0, 10, 8, 4.6), ('LQ', '液氯储罐区', 1, '一级重大危险源 · 液氯储罐', 30, 0, 10, 8, 3.8), ('CK', '成品仓库', 3, '烧碱/片碱成品', 0, 14, 13, 6, 4.0), ('GF', '公辅站', 4, '循环水 · 空压 · 变电', 16, 14, 10, 6, 3.2), ('ZH', '综合楼 / 中控室', 4, '中控室、办公', 29, 14, 11, 6, 5.0)]
    con.executemany('INSERT INTO areas VALUES(?,?,?,?,?,?,?,?,?)', areas)
    dev_rows = [('EQ-D-P-204A', '循环泵 A', 'P-204A', '动设备', '泵', 'IH100-65-200', '湘电泵业', '2019-04-12', 'DJ', 0, 0, 1, 'A', '在用', 86, D(-353), D(12), 365, 12840, 4000, 4200, '机械密封', 1, 2, 5, [1], 1, 6, '机械密封渗漏，观察运行；轴承温度偏高'), ('EQ-D-P-204B', '备用循环泵 B', 'P-204B', '动设备', '泵', 'IH100-65-200', '湘电泵业', '2019-04-12', 'DJ', 0, 0, 1, 'B', '备用', 96, D(-180), D(160), 365, 640, 4000, 300, '机械密封', 1, 2, 5, [], 0, 2, ''), ('EQ-D-C-301', '氯气压缩机 A', 'C-301A', '动设备', '压缩机', 'LYJ-1500/0.4', '杭氧', '2018-09-20', 'CL', 0, 1, 1, 'A', '在用', 90, D(-290), D(75), 365, 21600, 8000, 6100, '油气分离滤芯', 4, 2, 6, [], 0, 4, ''), ('EQ-S-E-301', '氯气冷却器', 'E-301A', '静设备', '换热器', 'BEM800-1.0-120', '兰石重装', '2018-09-20', 'CL', 0, 1, 1, 'A', '在用', 88, D(-320), D(45), 365, 0, 0, 0, '钛换热管', 0, 0, 6, lambda: None, 1, 3, '出口温度偏高 2.1℃，怀疑结垢'), ('EQ-S-R-101', '离子膜电解槽 A', 'R-101A', '静设备', '电解槽', 'NBZ-2.7 复极式', '蓝星北化机', '2020-03-15', 'DJ', 0, 0, 1, 'A', '在用', 93, D(-150), D(210), 365, 0, 0, 0, '离子膜', 6, 4, 6, [], 0, 5, ''), ('EQ-T-V-501', '液氯储罐 1#', 'V-501', '特种设备', '压力容器', 'DN3000×12000', '兰石重装', '2017-06-10', 'LQ', 1, 1, 1, 'A', '在用', 91, D(-720), D(8), 1095, 0, 0, 0, '液位计', 2, 1, 6, [], 0, 3, ''), ('EQ-T-V-502', '液氯储罐 2#', 'V-502', '特种设备', '压力容器', 'DN3000×12000', '兰石重装', '2017-06-10', 'LQ', 1, 1, 1, 'A', '在用', 94, D(-580), D(130), 1095, 0, 0, 0, '液位计', 2, 1, 6, [], 0, 2, ''), ('EQ-T-V-503', '液氯储罐 3#', 'V-503', '特种设备', '压力容器', 'DN3000×12000', '兰石重装', '2017-06-10', 'LQ', 1, 1, 1, 'A', '在用', 96, D(-450), D(260), 1095, 0, 0, 0, '液位计', 2, 1, 6, [], 0, 1, ''), ('EQ-A-PSV-501', '安全阀 PSV-501', 'PSV-501', '安全附件', '安全阀', 'A42Y-25C DN80', '上海阀门厂', '2022-05-08', 'LQ', 0, 1, 1, 'A', '在用', 97, D(-363), D(2), 365, 0, 0, 0, '阀座密封', 2, 1, 5, [], 0, 1, ''), ('EQ-A-PSV-502', '安全阀 PSV-502', 'PSV-502', '安全附件', '安全阀', 'A42Y-25C DN80', '上海阀门厂', '2022-05-08', 'LQ', 0, 1, 1, 'A', '在用', 97, D(-270), D(95), 365, 0, 0, 0, '阀座密封', 2, 1, 5, [], 0, 1, ''), ('EQ-T-PL-01', '氯气管道（GC1）', 'PL-CL2-01', '特种设备', '压力管道', 'DN300 16MnR', '—', '2017-06-10', 'CL', 1, 1, 1, 'A', '在用', 92, D(-305), D(60), 1095, 0, 0, 0, '垫片', 6, 4, 6, [], 0, 2, ''), ('EQ-D-P-401', '事故氯吸收循环泵', 'P-401', '动设备', '泵', 'IH80-50-160', '湘电泵业', '2019-11-02', 'LQ', 0, 1, 1, 'A', '在用', 95, D(-330), D(35), 365, 8200, 4000, 3850, '机械密封', 1, 2, 5, [], 0, 1, ''), ('EQ-A-RD-501', '爆破片 RD-501', 'RD-501', '安全附件', '爆破片', 'LFTA-25 DN80', '沈阳特种阀', '2025-06-18', 'LQ', 0, 1, 1, 'B', '在用', 99, D(-181), D(180), 365, 0, 0, 0, '爆破片组件', 2, 1, 6, [], 0, 1, ''), ('EQ-E-TR-01', '1# 主变压器', 'TR-01', '电气', '变压器', 'SZ11-10000/35', '特变电工', '2018-01-15', 'GF', 0, 0, 0, 'B', '在用', 94, D(-245), D(120), 365, 0, 0, 0, '绝缘油', 2, 1, 6, [], 0, 1, ''), ('EQ-S-W-01', '循环水冷却塔 A', 'CT-01A', '静设备', '冷却塔', 'BL-800', '中化工程', '2018-01-15', 'GF', 0, 0, 0, 'C', '在用', 97, D(-345), D(20), 365, 0, 0, 0, '布水器', 1, 1, 6, [], 0, 1, '')]
    for r in dev_rows:
        code, name, tag, cat, sub, model, maker, inst, area, sp, mj, cl, level, status, health, last_i, next_i, cycle, run_h, seal_l, seal_h, spare, stock, safe, upto, missing, do, dt, note = r
        if callable(missing):
            missing = []
        install = date.fromisoformat(inst)
        last_i_d = date.fromisoformat(last_i)
        dates = [D(-900), D(-870), D(-850), (install + timedelta(days=20)).isoformat(), D(-30), last_i, D(-180) if upto >= 6 else '', '']
        stages = _stages(upto, dates, last_i, missing)
        con.execute('INSERT INTO devices VALUES(' + ','.join(['?'] * 29) + ')', (code, name, tag, cat, sub, model, maker, 'SN-' + hashlib.md5(code.encode()).hexdigest()[:8].upper(), inst, area, sp, mj, cl, level, status, health, last_i, next_i, cycle, run_h, seal_l, seal_h, spare, stock, safe, stages, do, dt, note))
    ins = [('FT-204', '烧碱流量计', '流量', 'DJ', 'FIC-204', 'DCS', 0, 100, 82, 20, 0, '', 1, 12, D(-347), D(18), 'JD-2025-0418', '在用', None, None), ('PT-204', '泵出口压力变送器', '压力', 'DJ', 'SIF-204', 'SIS', 0, 1.6, 1.1, 0.15, 1, 'SIL1', 1, 12, D(-288), D(77), 'JD-2026-0142', '在用', None, None), ('TT-301', '氯气冷却后温度', '温度', 'CL', 'TIC-301', 'DCS', 0, 100, 45, 5, 0, '', 1, 12, D(-225), D(140), 'JD-2025-1121', '在用', None, None), ('AT-501', '尾气氯气浓度分析', '分析', 'LQ', 'AI-501', 'DCS', 0, 100, 30, 0, 0, '', 1, 12, D(-313), D(52), 'JD-2025-0912', '在用', None, None), ('LT-501', '液氯储罐 1# 液位', '液位', 'LQ', 'SIF-201', 'SIS', 0, 4.0, 3.2, 0.5, 1, 'SIL2', 1, 12, D(-353), D(12), 'JD-2025-1103', '在用', None, None), ('PT-501', '液氯储罐 1# 压力', '压力', 'LQ', 'SIF-201', 'SIS', 0, 2.5, 1.8, 0.3, 1, 'SIL2', 1, 12, D(-165), D(200), 'JD-2026-0309', '在用', None, None), ('FT-302', '蒸汽流量计', '流量', 'GF', 'FIC-302', 'DCS', 0, 30, 22, 2, 0, '', 1, 12, D(-332), D(33), 'JD-2025-0781', '在用', None, None), ('FT-303', '原盐计量皮带秤', '流量', 'DJ', 'WIC-303', 'DCS', 0, 120, 100, 0, 0, '', 1, 12, D(-275), D(90), 'JD-2026-0055', '在用', None, None), ('AT-101', '氢气纯度分析', '分析', 'DJ', 'SIF-101', 'SIS', 80, 100, 98, 92, 1, 'SIL2', 0, 12, D(-307), D(58), 'JZ-2025-0233', '在用', None, None), ('TT-204', '电解槽温度', '温度', 'DJ', 'TIC-204', 'DCS', 60, 100, 92, 80, 0, '', 1, 12, D(-185), D(180), 'JD-2026-0288', '在用', None, None), ('PT-205', '循环水压力变送器', '压力', 'GF', 'PIC-205', 'DCS', 0, 1.0, 0.7, 0.3, 0, '', 1, 12, D(-362), D(3), 'JD-2025-1230', '在用', None, None), ('LT-502', '液氯储罐 2# 液位', '液位', 'LQ', 'SIF-202', 'SIS', 0, 4.0, 3.2, 0.5, 1, 'SIL2', 1, 12, D(-215), D(150), 'JD-2026-0210', '在用', None, None), ('TT-501', '氯气液化器温度', '温度', 'LQ', 'SIF-205', 'SIS', -60, 0, -35, -45, 1, 'SIL2', 1, 12, D(-270), D(95), 'JD-2025-0966', '在用', None, None), ('LT-102', '电解槽液位', '液位', 'DJ', 'SIF-206', 'SIS', 0, 1.2, 0.95, 0.3, 1, 'SIL1', 0, 12, D(-305), D(60), 'JZ-2025-0711', '在用', None, None)]
    con.executemany('INSERT INTO instruments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ins)
    loops = [('SIF-101', '电解槽氢气纯度低联锁（停整流）', 'SIL2', 'DJ', 'AT-101', 'SIS-01', '整流装置停机', 180, D(-140), D(40), '投用', None, None, None), ('SIF-102', '氯气压力高联锁（停氯压机）', 'SIL2', 'CL', 'PT-302', 'SIS-01', 'C-301A/B 停机', 180, D(-60), D(120), '投用', None, None, None), ('SIF-201', '液氯储罐 1# 液位高高联锁（紧急切断）', 'SIL2', 'LQ', 'LT-501', 'SIS-02', '进料紧急切断阀 XV-501', 180, D(-155), D(25), '投用', None, None, None), ('SIF-202', '液氯储罐 2# 液位高高联锁（紧急切断）', 'SIL2', 'LQ', 'LT-502', 'SIS-02', 'XV-502', 180, D(-30), D(150), '投用', None, None, None), ('SIF-203', '事故氯吸收装置启动联锁', 'SIL1', 'LQ', 'AT-503', 'SIS-02', '事故氯吸收循环泵 P-401 启动', 180, D(-165), D(15), '旁路中', now_s(3.0), 'AP-2026-1216-01', None), ('SIF-204', '循环泵出口压力低联锁（P-204A 停机）', 'SIL1', 'DJ', 'PT-204', 'SIS-01', 'P-204A 停机 / 备泵自启', 180, D(-180), D(0), '投用', None, None, 'CHG-2026-018'), ('SIF-205', '氯气液化器温度低联锁', 'SIL2', 'LQ', 'TT-501', 'SIS-02', '液氯进料切断', 180, D(-85), D(95), '投用', None, None, None), ('SIF-206', '电解槽液位低联锁', 'SIL1', 'DJ', 'LT-102', 'SIS-01', '整流降电流', 180, D(-120), D(60), '投用', None, None, None)]
    con.executemany('INSERT INTO sif_loops VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', loops)
    gds = [('GD-101', '氢气（可燃）', 'DJ', '25%LEL 报警 / 50%LEL 联锁', '排风联锁', D(-277), D(88), '正常', None), ('GD-201', '氯气（有毒）', 'CL', '1 mg/m³ 报警 / 3 mg/m³ 联锁', '事故氯吸收启动', D(-321), D(44), '正常', None), ('GD-202', '氯气（有毒）', 'CL', '1 mg/m³ 报警', '声光报警', D(-195), D(170), '正常', None), ('GD-301', '氯气（有毒）', 'LQ', '1 mg/m³ 报警 / 3 mg/m³ 联锁', '紧急切断 / 吸收启动', D(-350), D(15), '正常', None), ('GD-302', '氯气（有毒）', 'LQ', '1 mg/m³ 报警', '声光报警', D(-359), D(6), '正常', None), ('GD-303', '氯气（有毒）', 'LQ', '1 mg/m³ 报警', '事故氯吸收', D(-65), D(300), '正常', None)]
    con.executemany('INSERT INTO gds VALUES(?,?,?,?,?,?,?,?,?)', gds)
    N8 = [('apply', '申请'), ('risk', '风险评估与告知'), ('ctrl', '管控措施'), ('approve', '审批'), ('impl', '实施'), ('accept', '验收'), ('archive', '资料归档'), ('close', '关闭')]

    def nodes(done_map):
        out = []
        for k, n in N8:
            v = done_map.get(k)
            out.append({'key': k, 'name': n, 'done': bool(v and v[0]), 'time': v[1] if v and v[0] else '', 'ev': v[2] if v else ''})
        return json.dumps(out, ensure_ascii=False)
    ch = [('CHG-2026-018', 'P-204A 循环泵电机扩容（75kW→90kW）', '设备变更', 'P-204A / EQ-D-P-204A', '设备工程师 张工', '中', D(-18), '整改中', nodes({'apply': (1, D(-18), '变更申请单 CHG-2026-018'), 'ctrl': (1, D(-15), '风险消减措施清单（附联锁复核要求）'), 'approve': (1, D(-14), '审批单 AP-018（设备+安全总监）'), 'impl': (1, D(-8), '施工记录、电机试验报告'), 'archive': (0, None, None), 'risk': (0, None, None), 'accept': (0, None, None), 'close': (0, None, None)}), json.dumps([{'name': '设备档案 P-204A', 'updated': True}, {'name': '仪表回路 SIF-204', 'updated': False}, {'name': '操作规程 SOP-204', 'updated': False}, {'name': '联锁因果图 / 清单', 'updated': False}, {'name': '培训记录 TR-204', 'updated': False}], ensure_ascii=False)), ('CHG-2026-016', 'FT-204 量程由 0–60 调整为 0–100 m³/h', '仪表/控制变更', 'FT-204', '仪表工程师 李工', '低', D(-40), '已关闭', nodes({'apply': (1, D(-40), '变更申请单 CHG-2026-016'), 'risk': (1, D(-39), '风险评估记录 R-016'), 'ctrl': (1, D(-39), 'DCS 组态截图、报警值调整清单'), 'approve': (1, D(-38), '审批单 AP-016'), 'impl': (1, D(-36), '组态修改记录'), 'accept': (1, D(-35), '联合确认单'), 'archive': (1, D(-34), '仪表台账、回路清单已更新'), 'close': (1, D(-34), '关闭确认')}), '[]'), ('CHG-2026-019', '盐水浓度上限由 310 g/L 调整为 315 g/L', '工艺变更', '电解单元 DJ-01', '工艺工程师 王工', '高', D(-3), '待审批', nodes({'apply': (1, D(-3), '变更申请单 CHG-2026-019'), 'risk': (1, D(-2), 'HAZOP 分析记录（附风险等级：高）'), 'ctrl': (1, D(-2), '补偿措施：提高盐水精制频次'), 'approve': (0, None, None), 'impl': (0, None, None), 'accept': (0, None, None), 'archive': (0, None, None), 'close': (0, None, None)}), '[]'), ('CHG-2026-020', 'E-301 换热管材质由 TA2 替代为 TA10', '设备变更', 'E-301A / EQ-S-E-301', '设备工程师 张工', '中', D(-9), '待验收', nodes({'apply': (1, D(-9), '变更申请单 CHG-2026-020'), 'risk': (1, D(-8), '风险评估记录 R-020'), 'ctrl': (1, D(-8), '材质证明、焊接工艺评定'), 'approve': (1, D(-7), '审批单 AP-020'), 'impl': (1, D(-3), '施工记录、试压记录'), 'accept': (0, None, None), 'archive': (0, None, None), 'close': (0, None, None)}), '[]')]
    con.executemany('INSERT INTO changes VALUES(?,?,?,?,?,?,?,?,?,?)', ch)
    RL = [('一', '主要负责人和安全管理人员未依法经考核合格', '自动', 1, '人员资质库：主要负责人、安全管理人员考核合格证均在有效期'), ('二', '特种作业人员未持证上岗', '自动', 1, '在岗特种作业人员 12 人，证书均在有效期；排班与持证名单一致'), ('三', '“两重点一重大”外部安全防护距离不符合国标', '人工', 1, '外部防护距离评估报告在有效期（个人/社会风险可接受）'), ('四', '重点监管危险工艺未实现自动化控制/紧急停车，或系统未投用', '半自动', 1, 'DCS 自动投用率 98.2%；SIS 回路 8 条，投用 7 条（1 条在审批旁路期内）'), ('五', '一、二级重大危险源罐区未实现紧急切断 / 未配独立 SIS', '自动', 1, '液氯罐区 3 台储罐均配独立 SIS 与紧急切断阀（SIF-201/202/205）'), ('六', '全压力式液化烃储罐未按国标设注水措施', '半自动', 1, '不涉及液化烃储罐（企业无此物料）'), ('七', '液化气体充装未使用万向管道充装系统', '人工', 1, '液氯充装采用万向管道充装系统，验收记录齐全'), ('八', '氯气等剧毒气体管道穿越厂区外公共区域', '人工', 1, '氯气管道全部在厂区内，无穿越公共区域管段'), ('九', '地区架空电力线路穿越生产区且不符合国标', '人工', 1, '35kV 架空线路不穿越生产区'), ('十', '在役化工装置未经正规设计且未进行安全设计诊断', '半自动', 1, '各装置设计文件、安全设计诊断报告已归档'), ('十一', '使用淘汰落后安全技术工艺、设备目录列出的工艺、设备', '自动', 1, '淘汰目录比对：0 项命中'), ('十二', '可燃/有毒气体场所未按国标设检测报警装置；爆炸危险场所未用防爆电气', '半自动', 1, 'GDS 点位 6 个均在有效检定/校准期内，覆盖比对 100%'), ('十三', '控制室/机柜间面向火灾爆炸危险性装置一侧不满足防火防爆要求', '人工', 1, '中控室位于综合楼，抗爆评估结论满足要求'), ('十四', '未设双重电源，自动化控制系统未设 UPS', '半自动', 1, '双电源切换记录、UPS 巡检记录齐全（后备 ≥30 min）'), ('十五', '安全阀、爆破片等安全附件未正常投用', '自动', 1, '安全附件台账 4 台，均投用；PSV-501 校验将于 2 天后到期（已预警）'), ('十六', '未建立全员安全生产责任制或未制定实施隐患排查治理制度', '半自动', 1, '全员责任制已签；隐患排查台账运行正常'), ('十七', '未制定操作规程和工艺控制指标', '自动', 1, '规程库覆盖 6 套装置；最近评审日期均在 3 年有效期内'), ('十八', '未制定动火、受限空间等特殊作业管理制度，或制度未有效执行', '半自动', 1, '特殊作业制度在册；本月作业票 14 张，闭环 13 张，1 张待验收'), ('十九', '新工艺未经试验直接生产；首次使用工艺未论证；新建装置未制定试生产方案；精细化工未做反应安全风险评估', '半自动', 1, '本期无新改扩项目'), ('二十', '未分区分类储存、超量超品种储存、禁配物质混放', '半自动', 1, '储存台账与设计一致；禁配矩阵比对 0 冲突')]
    for i, (clause, title, mode, judged, ev) in enumerate(RL, 1):
        con.execute('INSERT INTO redlines VALUES(?,?,?,?,?,?,?,?)', (i, clause, title, mode, 0, judged, ev, '立即停止相关作业，报告主要负责人，制定治理方案（整改措施、责任、资金、时限、预案）'))
    duties = [('主要负责人', '带班值班', '每周', D(-1), D(6), '已完成', '带班记录 2026-W50'), ('主要负责人', '重大危险源包保履职', '每月', D(-10), D(20), '已完成', '包保履职记录 11 月'), ('技术负责人（包保）', '重大危险源技术管理核验', '每月', D(-8), D(22), '已完成', '核验记录：监测点表、SIS 清单'), ('操作负责人（包保）', '罐区现场巡检与旁路管控', '每周', D(-12), D(-2), '逾期', '未提交本周履职记录（已逾期 2 天）'), ('安全管理人员', '隐患排查治理', '每周', D(-2), D(5), '已完成', '隐患台账本周新增 3 项，整改 3 项'), ('设备工程师', '到期检验计划跟踪', '每月', D(-6), D(24), '已完成', '未来 90 天检验计划已编制'), ('仪表工程师', 'SIF 回路检验测试跟踪', '每月', D(-5), D(25), '已完成', 'SIF-201 测试工单已排期'), ('班组长', '巡检与交接班', '每班', D(0), D(0), '已完成', '扫码巡检 12 个点位全部到位')]
    con.executemany('INSERT INTO duties(role,item,cycle,last_done,due,status,evidence) VALUES(?,?,?,?,?,?,?)', duties)
    docs = [('辨识、分级记录', 1, D(-200)), ('重大危险源基本特征表', 1, D(-200)), ('涉及的所有化学品安全技术说明书（SDS）', 1, D(-90)), ('区域位置图、平面布置图、工艺流程图和主要设备一览表', 1, D(-200)), ('重大危险源安全管理规章制度及安全操作规程', 1, D(-120)), ('安全监测监控系统、措施说明、检测、检验结果', 1, D(-60)), ('重大危险源事故应急预案、评审意见、演练计划和评估报告', 1, D(-45)), ('安全评估报告或者安全评价报告', 1, D(-210)), ('重大危险源关键装置、重点部位的责任人、责任机构名称', 1, D(-200)), ('重大危险源场所安全警示标志的设置情况', 0, ''), ('其他文件、资料', 1, D(-30))]
    con.executemany('INSERT INTO major_docs(item,has,updated) VALUES(?,?,?)', docs)
    start = TODAY - timedelta(days=29)
    for i in range(30):
        dt = (start + timedelta(days=i)).isoformat()
        shift = ['甲', '乙', '丙'][i % 3]
        out = round(552 + random.uniform(-5, 5), 1)
        eff = round(95.6 + random.uniform(-0.22, 0.22), 2)
        volt = round(3.12 + random.uniform(-0.012, 0.012), 3)
        load = round(92.0 + random.uniform(-1.2, 1.2), 1)
        ppt = 2200 + random.uniform(-7, 7)
        spt = 0.422 + random.uniform(-0.004, 0.004)
        sapt = 1.562 + random.uniform(-0.005, 0.005)
        wpt = 6.5 + random.uniform(-0.12, 0.12)
        note = ''
        if i == 27:
            out, eff, volt, load, ppt = (551.0, 91.9, 3.27, 92.3, 2015.0)
            spt, sapt, wpt = (0.423, 1.561, 6.52)
            note = 'DCS 均值：槽压 3.27 V，电流效率 91.9%'
        elif i == 28:
            out, eff, volt, load, ppt = (550.2, 95.5, 3.121, 92.1, 2204.0)
            spt, sapt, wpt = (0.443, 1.564, 6.55)
            note = '蒸发真空度 -0.086 MPa（偏高），蒸汽单耗上升'
        elif i == 29:
            note = '日报已提交（截至 08:00）'
        con.execute('INSERT INTO reports(date,shift,power_kwh,water_m3,steam_t,salt_t,output_t,current_eff,cell_voltage,load_pct,note,status)\n                       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', (dt, shift, round(ppt * out, 0), round(wpt * out, 1), round(spt * out, 2), round(sapt * out, 2), out, eff, volt, load, note, '已提交'))
    for k, v in DEFAULT_CONFIG.items():
        cfg_set(con, k, v)
    con.commit()

def _ensure_col(con, table, col, decl):
    cols = [r['name'] for r in con.execute(f'PRAGMA table_info({table})')]
    if col not in cols:
        con.execute(f'ALTER TABLE {table} ADD COLUMN {col} {decl}')
AREA_KINDS = {'DJ': 'electrolysis', 'CL': 'chlorine', 'LQ': 'tankfarm', 'CK': 'warehouse', 'GF': 'utilities', 'ZH': 'office', 'YS': 'utilities', 'JZ': 'generic', 'ZN': 'generic', 'DD': 'generic', 'CZ': 'warehouse'}

def init_db():
    fresh = not os.path.exists(DB_PATH)
    con = get_db()
    con.executescript(SCHEMA)
    if fresh or con.execute('SELECT COUNT(*) c FROM areas').fetchone()['c'] == 0:
        seed(con)
    _ensure_col(con, 'areas', 'kind', "TEXT DEFAULT 'generic'")
    _ensure_col(con, 'devices', 'health_formula', 'INTEGER DEFAULT 0')
    _ensure_col(con, 'devices', 'host_code', "TEXT DEFAULT ''")
    for code, kind in AREA_KINDS.items():
        con.execute("UPDATE areas SET kind=? WHERE code=? AND (kind IS NULL OR kind='' OR kind='generic')", (kind, code))
    _HOST_MAP = {'EQ-A-PSV-501': 'EQ-T-V-501', 'EQ-A-PSV-502': 'EQ-T-V-502', 'EQ-A-RD-501': 'EQ-T-V-501'}
    for _ac, _hc in _HOST_MAP.items():
        con.execute('UPDATE devices SET host_code=? WHERE code=?', (_hc, _ac))
    con.commit()
    con.close()
LEVEL_ORDER = {'L4': 4, 'L3': 3, 'L2': 2, 'L1': 1}

def _mad(xs):
    m = statistics.median(xs)
    return statistics.median([abs(x - m) for x in xs])

def _pct(x, m):
    return (x - m) / m * 100 if m else 0.0
HARD_LIMITS = {'power': (2050, 2450, 'both'), 'steam': (0.395, 0.455, 'both'), 'salt': (1.53, 1.6, 'both'), 'water': (None, 7.0, 'high'), 'eff': (93.5, None, 'low'), 'volt': (None, 3.22, 'high')}
IND_LABEL = {'power': ('吨碱交流电耗', 'kWh/t'), 'steam': ('吨碱蒸汽耗', 't/t'), 'salt': ('吨碱原盐耗', 't/t'), 'water': ('吨碱水耗', 'm³/t'), 'eff': ('电流效率', '%'), 'volt': ('平均槽压', 'V')}
SODIUM_HARD_LIMITS = {'power': (8000, 12000, 'both'), 'salt': (2.0, 3.0, 'both'), 'eff': (80, None, 'low'), 'volt': (None, 7.5, 'high'), 'nitrogen': (None, None, 'both')}
SODIUM_LABELS = {'power': ('吨粗钠直流电单耗', 'kWh/t'), 'salt': ('吨粗钠原盐单耗', 't/t'), 'eff': ('电流效率', '%'), 'volt': ('单槽槽压', 'V'), 'nitrogen': ('吨粗钠氮气单耗', 'm³/t')}

def _add_d4_pts(rows):
    for r in rows:

        def _pt(num, _r=r):
            return num / _r['output_t'] if num is not None and _r.get('output_t') else None
        r['power_pt'] = _pt(r.get('power_kwh'))
        r['steam_pt'] = _pt(r.get('steam_t'))
        r['salt_pt'] = _pt(r.get('salt_t'))
        r['water_pt'] = _pt(r.get('water_m3'))
        r['nitrogen_pt'] = _pt(r.get('nitrogen_t'))
    return rows

def load_reports(con):
    rows = [dict(r) for r in con.execute('SELECT * FROM reports ORDER BY date')]
    return _add_d4_pts(rows)

def _d4_date(v):
    if v is None:
        return None
    if isinstance(v, (int, float)) and v > 100000000000.0:
        return datetime.fromtimestamp(v / 1000).date().isoformat()
    s = str(v).strip()[:10]
    try:
        return date.fromisoformat(s).isoformat()
    except Exception:
        return None

def _d4_num(v):
    if v is None or v == '':
        return None
    try:
        f = float(str(v).replace(',', ''))
    except Exception:
        return None
    return f if math.isfinite(f) else None

def load_d4_source(con):
    rows = load_reports(con)
    _第三方 = {'mode': 'chlor', 'source': '工作台日报表（氯碱口径）', 'days': len({r['date'] for r in rows}), 'latest_date': rows[-1]['date'] if rows else '', 'archive_days': None, 'live_days': 0}
    return (rows, 'chlor', _第三方)

def compute_d4(con, rows=None, mode=None):
    _第三方 = None
    if rows is None:
        rows, mode, _第三方 = load_d4_source(con)
    _add_d4_pts(rows)
    _labels = SODIUM_LABELS if mode == 'sodium' else IND_LABEL
    _hard = dict(SODIUM_HARD_LIMITS if mode == 'sodium' else HARD_LIMITS)
    try:
        _ov = json.loads(cfg_get(con, 'hard_limits_json', '') or '{}')
        for _k, _v in _ov.items():
            if _k in _hard and isinstance(_v, (list, tuple)) and (len(_v) == 3):
                _hard[_k] = tuple(_v)
    except Exception:
        pass
    dates = sorted({r['date'] for r in rows})
    recent = set(dates[-3:])
    src = {'power': 'power_pt', 'salt': 'salt_pt', 'eff': 'current_eff', 'volt': 'cell_voltage', 'nitrogen': 'nitrogen_pt'} if mode == 'sodium' else {'power': 'power_pt', 'steam': 'steam_pt', 'salt': 'salt_pt', 'water': 'water_pt', 'eff': 'current_eff', 'volt': 'cell_voltage'}
    stats: Dict[str, Any] = {}
    for key, col in src.items():
        base = [r for r in rows if r['date'] not in recent]
        by_shift = {}
        for s in {r['shift'] for r in base}:
            vals = [r[col] for r in base if r['shift'] == s and r[col] is not None]
            by_shift[s] = (statistics.median(vals), _mad(vals), len(vals)) if vals else (None, None, 0)
        allv = [r[col] for r in base if r[col] is not None]
        glob = (statistics.median(allv), _mad(allv)) if allv else (None, None)
        pts = []
        for r in rows:
            if r['date'] in recent and r[col] is not None:
                m, mad, n = by_shift.get(r['shift'], (glob[0], glob[1], 0))
                if m is None or mad is None:
                    continue
                sigma = 1.4826 * mad + 1e-09
                z = (r[col] - m) / sigma
                pts.append({'date': r['date'], 'shift': r['shift'], 'value': r[col], 'median': m, 'mad': mad, 'z': z, '_col': col, '_key': key})
        stats[key] = {'label': _labels[key][0], 'unit': _labels[key][1], 'hard': _hard[key], 'median': glob[0], 'mad': glob[1], 'base_days': len(base), 'points': pts, 'series': [{'date': r['date'], 'value': r[col]} for r in rows]}
    stats['_第三方'] = _第三方 or {'mode': mode or 'chlor', 'source': '指定数据源', 'days': len(dates), 'latest_date': dates[-1] if dates else '', 'archive_days': None, 'live_days': 0}
    anomalies: Dict[str, List[Dict[str, Any]]] = {}
    for key, st in stats.items():
        if key.startswith('_'):
            continue
        lo, hi, mode = st['hard']
        for p in st['points']:
            v, z = (p['value'], p['z'])
            if mode == 'high' and z < 2.5:
                continue
            if mode == 'low' and z > -2.5:
                continue
            direction = 'up' if z > 0 else 'down'
            hard_hit = hi is not None and v > hi or (lo is not None and v < lo)
            sev = 'strong' if abs(z) >= 3.5 or hard_hit else 'mild'
            item = {'key': key, 'label': st['label'], 'unit': st['unit'], 'value': round(v, 3), 'median': round(p['median'], 3), 'z': round(z, 2), 'pct': round(_pct(v, p['median']), 2), 'dir': direction, 'sev': sev, 'hard_hit': bool(hard_hit), 'hard': st['hard'][:2], 'shift': p['shift']}
            anomalies.setdefault(p['date'], []).append(item)
    return (stats, anomalies)

def _active_d3(con):
    sig = []
    for r in con.execute("SELECT * FROM sif_loops WHERE status='旁路中'"):
        sig.append({'text': f"联锁回路 {r['loop_id']}（{r['desc']}）处于旁路中，审批单 {r['bypass_approved']}，计划恢复 {r['bypass_until']}", 'area': r['area']})
    for r in con.execute("SELECT * FROM gds WHERE status!='正常'"):
        sig.append({'text': f"气体探测器 {r['tag']} 状态：{r['status']}", 'area': r['area']})
    return sig

def _active_d1(con):
    sig = []
    for d in con.execute("SELECT * FROM devices WHERE status IN ('在用','备用')"):
        if d['defects_open'] and d['defects_open'] > 0:
            sig.append({'text': f"设备 {d['code']}（{d['name']}）存在未闭环缺陷：{d['defect_note'] or '缺陷处理中'}", 'area': d['area']})
    return sig

def _active_d2(con):
    sig = []
    for c in con.execute('SELECT * FROM changes'):
        nodes = json.loads(c['nodes'])
        if c['status'] not in ('已关闭', '已取消') and any((not n['done'] for n in nodes)):
            miss = [n['name'] for n in nodes if not n['done']]
            sig.append({'text': f"变更单 {c['id']}（{c['title']}）存在未完成节点：{'、'.join(miss)}", 'area': '全厂'})
    for d in con.execute("SELECT * FROM duties WHERE status='逾期'"):
        sig.append({'text': f"履职逾期：{d['role']} — {d['item']}（应于 {d['due']} 前完成）", 'area': '全厂'})
    return sig
AREA_OF = {'power': 'DJ', 'volt': 'DJ', 'eff': 'DJ', 'steam': 'GF', 'water': 'GF', 'salt': 'DJ', 'nitrogen': 'DJ'}

def _loop_rate(loops):
    if not loops or any((l['status'] not in ('投用', '旁路中', '停用') for l in loops)):
        return None
    return sum((l['status'] == '投用' for l in loops)) * 100 / len(loops)

def run_analysis(con, *, commit=True):
    alerts: List[Dict[str, Any]] = []
    _d4_rows, _d4_mode, _d4_第三方 = load_d4_source(con)
    stats, anomalies = compute_d4(con, _d4_rows, _d4_mode)
    _by_date = {r['date']: r for r in _d4_rows}
    d3 = _active_d3(con)
    d1 = _active_d1(con)
    d2 = _active_d2(con)
    _NA_CAUSES = {('power', 'up'): ['电流效率下降或单槽槽压升高，先核电效与逐槽槽压分布', '盐水浓度与 Ca/Mg 异常、膜衰减导致槽压升高', '电表/产量计量异常（须先排除）'], ('power', 'down'): ['非正常节能：产量虚增或电耗计量异常优先核查', '电流效率计算口径与化验结果不一致', '操作变更未同步（电流设定值变化）'], ('salt', 'up'): ['原盐纯度下降或含水率变化', '皮带秤计量偏差', '副反应增加'], ('salt', 'down'): ['计量秤偏差或产量口径异常', '原盐含水率变化'], ('eff', 'down'): ['离子膜泄漏或损伤', '盐水 Ca/Mg 超标、槽温偏离', '电效化验/计算口径异常'], ('eff', 'up'): ['电效计算或化验口径异常优先核查', '电流与产量计量异常'], ('volt', 'up'): ['膜老化、极间距变化', '盐水氯离子浓度偏低、阴极液浓度异常'], ('volt', 'down'): ['槽压计量异常', '短路或极间距变化'], ('nitrogen', 'up'): ['保护气管网泄漏', '化壳振膜等用气异常（参考当日氮气说明）', '流量计量异常'], ('nitrogen', 'down'): ['供气压力低或管网异常，保护气氛可能不足', '流量计量异常']}
    _NA_SHORT = {('power', 'up'): '疑似电流效率下降或槽压升高', ('power', 'down'): '疑似非正常节能，先核计量与产量口径', ('salt', 'up'): '疑似原料效率下降', ('salt', 'down'): '疑似计量或产量口径异常', ('eff', 'down'): '疑似膜损伤或盐水 Ca/Mg 异常', ('eff', 'up'): '疑似计量/化验口径异常', ('volt', 'up'): '疑似膜老化或极距/浓度异常', ('volt', 'down'): '疑似计量异常', ('nitrogen', 'up'): '疑似管网泄漏或用气异常', ('nitrogen', 'down'): '疑似供气不足，保护气氛风险'}
    for dt, items in sorted(anomalies.items()):
        keys = {i['key'] for i in items}
        bykey = {i['key']: i for i in items}
        if _d4_mode == 'sodium':
            _rel_areas = {AREA_OF.get(k, 'DJ') for k in keys}
            _rel_d3 = [s for s in d3 if s['area'] in _rel_areas]
            _rel_d1 = [s for s in d1 if s['area'] in _rel_areas]
            _out_t = (_by_date.get(dt, {}) or {}).get('output_t') or 0
            _handled = set()
            if 'power' in bykey and 'eff' in bykey and (bykey['power']['dir'] == 'down') and (bykey['eff']['dir'] == 'down'):
                _p, _e, _v = (bykey['power'], bykey['eff'], bykey.get('volt'))
                _causes = ['电流效率下降：盐水 Ca²⁺/Mg²⁺ 超标、槽温偏离、离子膜泄漏或损伤（建议优先级：高）', '电耗下降与效率下降并存，先核计量：电表/电流互感器、产量报表、电流效率计算口径', '槽压升高：膜老化、极间距变化、氯离子浓度偏低或阴极液浓度异常']
                if _rel_d3:
                    _causes.insert(0, '同区域存在 D3 信号：' + '；'.join((s['text'] for s in _rel_d3)))
                if _rel_d1:
                    _causes.append('同区域 D1 信号：' + '；'.join((s['text'] for s in _rel_d1[:2])))
                if d2:
                    _causes.append('D2 信号：' + '；'.join((s['text'] for s in d2[:2])))
                alerts.append(dict(uid=f'd4-{dt}-power', ts=dt + ' 10:12', level='L3', dim='D4', area='DJ', title=f"吨粗钠电耗 ↓{abs(_p['pct']):.1f}% 且电流效率 ↓、单槽槽压 {('↑' if _v else '—')}：疑似电流效率下降", detail=f"{dt}：吨粗钠直流电单耗 {_p['value']:.0f} kWh/t（同工况基线 {_p['median']:.0f}，{_p['pct']:+.1f}%，Z={_p['z']}），电流效率 {_e['value']:.1f}%（基线 {_e['median']:.1f}%，{_e['pct']:+.1f}%）" + (f"，单槽槽压 {_v['value']:.2f} V（基线 {_v['median']:.2f} V）" if _v else '') + f'；产量 {_out_t:.0f} t 与基线持平。' + ('【越硬限】' if _p['hard_hit'] or _e['hard_hit'] else ''), causes=_causes, steps=['① 核 D3：电表及电流/槽压变送器检定有效期、产量报表口径', '② 核 D1：电解槽健康、逐槽槽压/槽温分布、膜龄', '③ 核 D2：变更风险评估、验收与联锁旁路审批', '④ 进工艺：盐水 Ca/Mg、槽温底温、钠含钾化验趋势'], basis='企业单耗基线（历史档案+飞书日报合并，同工况）；AQ/T 3034-2022 4.9 安全操作，4.11 安全仪表', assignee='工艺工程师 / 电解车间', sort_order=0))
                _handled = {'power', 'eff'}
            for _i in items:
                if _i['key'] in _handled or _i['sev'] != 'strong':
                    continue
                _k = _i['key']
                _short = _NA_SHORT.get((_k, _i['dir']), '偏离同工况基线')
                _lvl = 'L3' if _i['hard_hit'] or abs(_i['z']) >= 5 else 'L2'
                _causes = list(_NA_CAUSES.get((_k, _i['dir']), ['偏离同工况基线，先核计量与工艺']))
                if _k == 'nitrogen' and _i['dir'] == 'down':
                    _causes.insert(0, '氮气用量异常下降可能伴随保护气氛不足，须优先核查供气压力与管网')
                if _rel_d3:
                    _causes.insert(0, '同区域存在 D3 信号：' + '；'.join((s['text'] for s in _rel_d3)))
                if _rel_d1:
                    _causes.append('同区域 D1 信号：' + '；'.join((s['text'] for s in _rel_d1[:2])))
                alerts.append(dict(uid=f'd4-{dt}-{_k}', ts=dt + ' 09:40', level=_lvl, dim='D4', area=AREA_OF.get(_k, 'DJ'), title=f"{_i['label']} {('↑' if _i['dir'] == 'up' else '↓')}{abs(_i['pct']):.1f}%：{_short}", detail=f"{dt}：{_i['label']} {_i['value']:.3f} {_i['unit']}（同工况基线 {_i['median']:.3f}，{_i['pct']:+.1f}%，Z={_i['z']}）；产量 {_out_t:.0f} t。" + ('【越硬限】' if _i['hard_hit'] else ''), causes=_causes, steps=['① 核 D3：相关计量仪表检定有效期与偏差', '② 核 D1：电解槽及关联设备健康、逐槽趋势', '③ 核 D2：变更与联锁旁路审批情况', '④ 进工艺：盐水浓度与 Ca/Mg、槽温底温、钠含钾化验趋势'], basis='企业单耗基线（历史档案+飞书日报合并，同工况）；AQ/T 3034-2022 4.9 安全操作，4.11 安全仪表', assignee='工艺工程师 / 电解车间', sort_order=1))
            continue
        rel_areas = {AREA_OF.get(k, 'DJ') for k in keys}
        rel_d3 = [s for s in d3 if s['area'] in rel_areas]
        rel_d1 = [s for s in d1 if s['area'] in rel_areas]
        rel_d2 = d2
        if 'power' in keys and 'eff' in keys and (bykey['power']['dir'] == 'down') and (bykey['eff']['dir'] == 'down'):
            p, e, v = (bykey['power'], bykey['eff'], bykey.get('volt'))
            level = 'L3'
            title = f"吨碱电耗 ↓{abs(p['pct']):.1f}% 且电流效率 ↓、槽压 {('↑' if v else '—')}：疑似电流效率下降"
            detail = f"{dt}（{p['shift']}班）：吨碱电耗 {p['value']:.0f} kWh/t（同工况基线 {p['median']:.0f}，{p['pct']:+.1f}%，Z={p['z']}），电流效率 {e['value']:.1f}%（基线 {e['median']:.1f}%，{e['pct']:+.1f}%）" + (f"，平均槽压 {v['value']:.3f} V（基线 {v['median']:.3f} V）" if v else '') + f"；产量 {(_by_date.get(dt, {}) or {}).get('output_t') or 0:.0f} t/日 与基线持平。" + ('【越硬限】' if p['hard_hit'] or e['hard_hit'] else '')
            causes = ['电流效率下降：盐水 Ca²⁺/Mg²⁺ 超标、槽温偏离、离子膜泄漏或损伤、电解槽检修后未恢复（建议优先级：高）', '槽压升高：膜老化、阳极涂层衰减、氯离子浓度偏低、阴极液浓度异常', '计量失真：电表/电流互感器、产量报表或电流效率计算口径异常（须先排除）', '操作与变更：CHG-2026-018（P-204A 电机扩容）是否影响转子电流/循环量；是否存在未审批旁路']
            steps = ['① 核 D3：FT-204 检定有效期、电流/电压变送器偏差、产量报表单位与折百口径', '② 核 D1：R-101A 电解槽健康分、近期电压趋势、离子膜运行时间；P-204A 缺陷与密封状态', '③ 核 D2：确认变更风险评估、验收记录和联锁旁路审批情况', '④ 以上排除后，进工艺：取盐水 Ca/Mg、槽温、槽压单槽分布、膜泄漏排查']
            basis = '企业单耗基线（同工况·班次分层）；GB 21341-2022 烧碱单位产品能源消耗限额；AQ/T 3034-2022 4.9 安全操作'
            area = 'DJ'
            dim = 'D4'
            uid = f'd4-{dt}-power'
            if rel_d3:
                level = 'L3'
                causes.insert(0, '同区域存在 D3 信号：' + '；'.join((s['text'] for s in rel_d3)))
            if rel_d1:
                causes.append('同区域 D1 信号：' + '；'.join((s['text'] for s in rel_d1[:2])))
            if rel_d2:
                causes.append('D2 信号：' + '；'.join((s['text'] for s in rel_d2[:2])))
            alerts.append(dict(uid=uid, ts=dt + ' 10:12', level=level, dim=dim, area=area, title=title, detail=detail, causes=causes, steps=steps, basis=basis, assignee='工艺工程师 / 电解车间主任', sort_order=0))
        elif 'steam' in keys and bykey['steam']['sev'] == 'strong' and (bykey['steam']['dir'] == 'up'):
            s = bykey['steam']
            level = 'L2'
            title = f"吨碱蒸汽耗 ↑{abs(s['pct']):.1f}%，产量持平：疑似蒸发/换热器结垢或真空度下降"
            detail = f"{dt}（{s['shift']}班）：吨碱蒸汽耗 {s['value']:.3f} t/t（同工况基线 {s['median']:.3f}，{s['pct']:+.1f}%，Z={s['z']}），产量与电耗均平稳；日报备注：蒸发真空度偏高。"
            causes = ['氯气冷却器 E-301A 结垢（出口温度偏高 2.1℃，存在未闭环缺陷）→ 换热效率下降、蒸汽耗上升', '蒸发/固碱系统真空度下降、冷凝水回用异常、保温失效', '蒸汽流量计 FT-302 漂移或疏水阀失效（计量/设备共因）']
            steps = ['① 核 FT-302 检定状态（33 天后到期）与蒸汽压力/温度补偿；② 查 E-301A 出口温度、真空度趋势；③ 查冷凝水回用与疏水阀；④ 安排在线清洗评估']
            basis = '企业单耗基线；AQ/T 3034-2022 4.10 设备完好性（预防性维护、缺陷闭环）'
            alerts.append(dict(uid=f'd4-{dt}-steam', ts=dt + ' 09:40', level=level, dim='D4', area='GF', title=title, detail=detail, causes=causes, steps=steps, basis=basis, assignee='工艺工程师 / 公辅站', sort_order=1))
        else:
            for i in items:
                if i['sev'] != 'strong':
                    continue
                if i['key'] == 'water' and i['dir'] == 'up':
                    alerts.append(dict(uid=f'd4-{dt}-water', ts=dt + ' 09:40', level='L2', dim='D4', area='GF', title=f"吨碱水耗 ↑{abs(i['pct']):.1f}%：疑似循环水泄漏或换热器内漏", detail=f"{dt}：水耗 {i['value']:.2f} m³/t（基线 {i['median']:.2f}，{i['pct']:+.1f}%）", causes=['循环水管网泄漏', '换热器内漏（钛管/管板）', '冷却塔旁滤或补水阀异常'], steps=['查循环水补水率与水池液位', '查各换热器回水水质/压差', '查旁滤与补水阀'], basis='企业单耗基线', assignee='公用工程主管', sort_order=2))
    for d in con.execute("SELECT * FROM devices WHERE status IN ('在用','备用')"):
        if d['next_inspect']:
            nd = (date.fromisoformat(d['next_inspect']) - _today()).days
            if nd < 0 and d['status'] == '在用':
                alerts.append(dict(uid=f"d1-{d['code']}-overdue", ts=D(0) + ' 08:00', level='L4', dim='D1', area=d['area'], title=f"红线：{d['name']}（{d['tag']}）超期未检仍在用（超 {abs(nd)} 天）", detail=f"下次检验/校验日期 {d['next_inspect']}，已超期 {abs(nd)} 天，设备状态：在用。", causes=['检验计划未按时执行'], steps=['立即停用或启用备用，安排送检/校验；报告主要负责人'], basis='《特种设备安全法》；TSG 21-2016；安全阀校验周期；20 条重大隐患 #15', assignee='特种设备管理员', sort_order=0))
            elif 0 <= nd <= 7:
                alerts.append(dict(uid=f"d1-{d['code']}-due7", ts=D(0) + ' 08:00', level='L1', dim='D1', area=d['area'], title=f"{d['name']}（{d['tag']}）将于 {nd} 天后到期（{d['next_inspect']}）", detail=f"设备等级 {d['level']}；请在本周内启动作业票与送检/校验安排。", causes=['到期倒计时进入 7 天窗口'], steps=['确认到期日与检验机构排期，生成工单'], basis='AQ/T 3034-2022 4.10；TSG 21-2016', assignee='设备工程师', sort_order=3))
        if d['seal_limit'] and d['seal_hours'] and (d['seal_hours'] >= d['seal_limit']):
            alerts.append(dict(uid=f"d1-{d['code']}-seal", ts=D(0) + ' 08:10', level='L2', dim='D1', area=d['area'], title=f"{d['name']}（{d['tag']}）{d['spare_name']}已运行 {d['seal_hours']:.0f} h，超过建议更换周期 {d['seal_limit']:.0f} h", detail=f"累计运行 {d['run_hours']:.0f} h；备件「{d['spare_name']}」库存 {d['spare_stock']} 件（安全库存 {d['spare_safe']}，当前缺料）。同时存在未闭环缺陷：{d['defect_note']}", causes=['预防性维护逾期未执行', '备件库存低于安全库存'], steps=['立即启动计划性更换工单', '启动备件紧急采购（库存已低于安全库存）', '更换后回写设备档案与备件出入库'], basis='AQ/T 3034-2022 4.10（预防性维护、缺陷闭环、备品配件管理）', assignee='设备工程师 / 维修班长', sort_order=2))
        if d['defects_open'] and d['health'] < 90 and (not d['seal_limit']):
            alerts.append(dict(uid=f"d1-{d['code']}-defect", ts=D(0) + ' 08:20', level='L2', dim='D1', area=d['area'], title=f"{d['name']}（{d['tag']}）存在未闭环缺陷，健康分 {d['health']}：{d['defect_note']}", detail=f"未闭环缺陷 {d['defects_open']} 项 / 累计 {d['defects_total']} 项；该设备为 {d['level']} 类关键设备。", causes=['缺陷处置超期未闭环', '同类缺陷重复发生'], steps=['按缺陷分级制定处置方案并验证关闭', '评估是否触发变更（MOC）'], basis='AQ/T 3034-2022 4.10 缺陷管理闭环', assignee='设备工程师', sort_order=2))
    _miss_dev = [dict(r) for r in con.execute("SELECT code,level FROM devices WHERE status IN ('在用','备用') AND (next_inspect IS NULL OR next_inspect='')")]
    if _miss_dev:
        _miss_a = sum((1 for d in _miss_dev if d['level'] == 'A'))
        alerts.append(dict(uid='d1-missing-inspect-dates', ts=D(0) + ' 08:00', level='L1', dim='D1', area='全厂', title=f'{len(_miss_dev)} 台在用设备未载明下次检验日期（其中 A 类 {_miss_a} 台），到期预警暂不可判定', detail='未载明设备在设备台账页显示「下次检验日期未载明」。请在飞书设备主数据补录下次检验日期，同步后自动恢复到期判定。', causes=['飞书设备主数据未录入下次检验日期'], steps=['在飞书补录下次检验日期（特种设备以检验报告下次检验日为准）'], basis='AQ/T 3034-2022 4.10；TSG 08 特种设备使用管理', assignee='设备工程师', sort_order=3))
    loops = [dict(r) for r in con.execute('SELECT * FROM sif_loops')]
    total_loops = len(loops)
    bypass = [l for l in loops if l['status'] == '旁路中']
    rate = _loop_rate(loops)
    for l in loops:
        if l['status'] == '旁路中' and l['bypass_until']:
            try:
                bt = datetime.strptime(l['bypass_until'][:16], '%Y-%m-%d %H:%M')
            except Exception:
                bt = datetime.now()
            mins = (bt - datetime.now()).total_seconds() / 60
            if mins < 0:
                alerts.append(dict(uid=f"d3-{l['loop_id']}-bypass-over", ts=now_s(), level='L4', dim='D3', area=l['area'], title=f"红线：联锁回路 {l['loop_id']} 旁路超期未恢复（超 {abs(mins) / 60:.1f} h）", detail=f"{l['desc']}；审批单 {l['bypass_approved']}，终止时间 {l['bypass_until']}。", causes=['旁路到期未恢复'], steps=['立即恢复联锁或办理延期审批', '报告中控室与安全总监'], basis='20 条重大隐患 #4（系统未投入使用）；AQ/T 3034-2022 4.11', assignee='仪表工程师 / 装置主管', sort_order=0))
            elif mins <= 240:
                alerts.append(dict(uid=f"d3-{l['loop_id']}-bypass-soon", ts=now_s(), level='L2', dim='D3', area=l['area'], title=f"联锁回路 {l['loop_id']} 旁路将在 {mins / 60:.1f} h 后到期，须按期恢复", detail=f"{l['desc']}；审批单 {l['bypass_approved']}，补偿措施：增加巡检频次、中控室悬挂告知牌。", causes=['旁路期限临近'], steps=['确认作业进度', '到期前恢复并现场确认、DCS 确认、班组长签字'], basis='AQ/T 3034-2022 4.11；企业联锁旁路管理制度', assignee='仪表工程师', sort_order=3))
        if l['status'] == '投用' and l['next_test']:
            nd = (date.fromisoformat(l['next_test']) - _today()).days
            if nd < 0:
                alerts.append(dict(uid=f"d3-{l['loop_id']}-test-over", ts=D(0) + ' 08:00', level='L3', dim='D3', area=l['area'], title=f"SIF 回路 {l['loop_id']} 检验测试超期 {abs(nd)} 天", detail=f"{l['desc']}；SIL {l['sil']}，测试周期 {l['test_cycle_days']} 天，上次测试 {l['last_test']}。", causes=['SIF 检验测试计划未执行'], steps=['补做检验测试并记录', '评估期间风险并加强监控'], basis='AQ/T 3034-2022 4.11；GB/T 21109', assignee='仪表工程师', sort_order=2))
            elif 0 <= nd <= 7:
                alerts.append(dict(uid=f"d3-{l['loop_id']}-test-soon", ts=D(0) + ' 08:00', level='L1', dim='D3', area=l['area'], title=f"SIF 回路 {l['loop_id']} 检验测试将于 {nd} 天后到期", detail=f"{l['desc']}；SIL {l['sil']}。", causes=['到期倒计时进入 7 天窗口'], steps=['确认测试工单与排期'], basis='AQ/T 3034-2022 4.11', assignee='仪表工程师', sort_order=3))
    if rate is not None and rate < 95:
        alerts.append(dict(uid='d3-lock-rate', ts=now_s(), level='L3', dim='D3', area='全厂', title=f'联锁投用率 {rate:.1f}%（< 95%）：{len(bypass)} 条回路处于旁路中', detail=f"应投用 {total_loops} 条，实际投用 {total_loops - len(bypass)} 条；旁路中：{', '.join((l['loop_id'] for l in bypass))}。", causes=['SIF-203 事故氯吸收启动联锁处于审批旁路期（至 ' + (bypass[0]['bypass_until'] if bypass else '—') + '）'], steps=['确认旁路作业内容与补偿措施', '到期立即恢复；复核 DCS 强制记录'], basis='AQ/T 3034-2022 4.11；鄂尔多斯条例 §26（保证自动控制投用率）', assignee='仪表主管', sort_order=1))
    for g in con.execute('SELECT * FROM gds'):
        if not g['next_cal']:
            continue
        nd = (date.fromisoformat(g['next_cal']) - _today()).days
        if nd < 0:
            alerts.append(dict(uid=f"d3-{g['tag']}-cal", ts=D(0) + ' 08:00', level='L3', dim='D3', area=g['area'], title=f"气体探测器 {g['tag']}（{g['medium']}）检定超期 {abs(nd)} 天", detail=f"下次检定 {g['next_cal']}；依据 JJG 693-2011 检定周期一般不超过 1 年。", causes=['送检计划未执行'], steps=['立即送检或更换备用探测器'], basis='JJG 693-2011 5.5；20 条 #12', assignee='仪表工程师', sort_order=1))
        elif 0 <= nd <= 7:
            alerts.append(dict(uid=f"d3-{g['tag']}-cal-soon", ts=D(0) + ' 08:00', level='L1', dim='D3', area=g['area'], title=f"气体探测器 {g['tag']}（{g['medium']}）检定将于 {nd} 天后到期", detail=f"下次检定 {g['next_cal']}。", causes=['到期倒计时进入 7 天窗口'], steps=['安排送检并准备备用探测器'], basis='JJG 693-2011；GB/T 50493-2019', assignee='仪表工程师', sort_order=3))
    for ins in con.execute('SELECT * FROM instruments'):
        if not ins['next_cal']:
            continue
        nd = (date.fromisoformat(ins['next_cal']) - _today()).days
        if nd < 0 and ins['is_strong'] and (ins['status'] == '在用'):
            alerts.append(dict(uid=f"d3-{ins['tag']}-cal-over", ts=D(0) + ' 08:00', level='L4', dim='D3', area=ins['area'], title=f"红线：强检仪表 {ins['tag']}（{ins['name']}）检定超期 {abs(nd)} 天仍在使用", detail=f"证书 {ins['cert_no']}，下次检定 {ins['next_cal']}。", causes=['强检到期未送检'], steps=['立即停用/隔离，送检合格后投用'], basis='《计量法》；JJG 规程；20 条 #12', assignee='仪表工程师', sort_order=0))
        elif 0 <= nd <= 7:
            alerts.append(dict(uid=f"d3-{ins['tag']}-cal-soon", ts=D(0) + ' 08:00', level='L1', dim='D3', area=ins['area'], title=f"仪表 {ins['tag']}（{ins['name']}）检定将于 {nd} 天后到期", detail=f"证书 {ins['cert_no']}；下次检定 {ins['next_cal']}。", causes=['到期倒计时进入 7 天窗口'], steps=['列入本周送检计划'], basis='JJG 693/695/365；《计量法》', assignee='仪表工程师', sort_order=3))
    _miss_cal = con.execute("SELECT COUNT(*) FROM instruments WHERE next_cal IS NULL OR next_cal=''").fetchone()[0] + con.execute("SELECT COUNT(*) FROM gds WHERE next_cal IS NULL OR next_cal=''").fetchone()[0]
    _sis_missing = con.execute("SELECT COUNT(*) FROM instruments WHERE system='SIS' AND (next_cal IS NULL OR next_cal='')").fetchone()[0]
    _sil_filled = con.execute("SELECT COUNT(*) FROM instruments WHERE sil IS NOT NULL AND sil!=''").fetchone()[0]
    if _miss_cal:
        alerts.append(dict(uid='d3-missing-cal-dates', ts=D(0) + ' 08:00', level='L1', dim='D3', area='全厂', title=f'{_miss_cal} 个测点未载明下次检定日期（其中 SIS {_sis_missing} 个），检定到期预警暂不可判定', detail=f'已填 SIL 等级 {_sil_filled} 个。请在飞书仪表测点台账补录检定日期与证书编号（机构、报告编号在检验鉴定记录中），同步后自动判定到期。', causes=['飞书测点台账未录入检定日期'], steps=['在飞书补录上次/下次检定日期与证书编号'], basis='JJG 693/695/365；AQ/T 3034-2022 4.11', assignee='仪表工程师', sort_order=3))
    _pending_loops = [l['loop_id'] for l in loops if l['status'] not in ('投用', '旁路中', '停用')]
    if _pending_loops:
        alerts.append(dict(uid='d3-loops-pending', ts=D(0) + ' 08:00', level='L1', dim='D3', area='全厂', title=f'{len(_pending_loops)} 条联锁回路状态待核实，投用率暂不可判定', detail='待核实回路：' + '、'.join(_pending_loops[:10]) + ('…' if len(_pending_loops) > 10 else '') + '。回路逻辑求解器、最终执行元件与功能测试日期尚未从台账补齐，请在飞书仪表测点台账补齐回路链后同步。', causes=['回路状态与拓扑未从台账补齐'], steps=['在飞书补齐回路状态、逻辑求解器、最终执行元件与下次功能测试日期'], basis='AQ/T 3034-2022 4.11；GB/T 21109', assignee='仪表工程师', sort_order=3))

    def _change_gaps(c):
        nodes = json.loads(c['nodes'])
        done = {n['key']: n['done'] for n in nodes}
        broken = not done.get('risk', False) and (done.get('ctrl') or done.get('approve') or done.get('impl') or done.get('accept'))
        unimp = [i['name'] for i in json.loads(c['impacts']) if not i['updated']]
        closed_loop_gap = done.get('accept', False) and (len(unimp) > 0 or not done.get('archive', False))
        return (broken, unimp if closed_loop_gap else [])
    for c in con.execute('SELECT * FROM changes'):
        if c['status'] in ('已关闭', '已取消'):
            continue
        broken, unimp = _change_gaps(c)
        if broken:
            nodes = json.loads(c['nodes'])
            miss = [n['name'] for n in nodes if not n['done']]
            alerts.append(dict(uid=f"d2-{c['id']}", ts=c['created'] + ' 09:00', level='L3', dim='D2', area='全厂', title=f"变更 {c['id']} 程序断链：未做风险评估即已实施，缺「{'、'.join(miss[:3])}」{('等' if len(miss) > 3 else '')}", detail=f"{c['title']}；类型 {c['type']}；状态：{c['status']}；未同步更新对象：{('、'.join(unimp) if unimp else '无')}。", causes=['未完成风险评估与告知即实施（对应鄂尔多斯条例 §29 程序缺失）', '变更后应同步更新的台账/规程/联锁清单/培训未闭环'], steps=['补做风险评估并留痕（不得倒签日期）', '逐项完成影响清单更新并上传证据', '验收合格后方可关闭变更'], basis='鄂尔多斯市危险化学品安全管理条例 §29、§55；AQ/T 3034-2022 4.15', assignee='变更发起人 / 安全管理人员', sort_order=1))
        elif unimp:
            alerts.append(dict(uid=f"d2-{c['id']}-impact", ts=c['created'] + ' 09:00', level='L3', dim='D2', area='全厂', title=f"变更 {c['id']} 已验收但未闭环：{len(unimp)} 项应更新对象未同步", detail=f"{c['title']}；未更新：{'、'.join(unimp)}。", causes=['变更后同步更新未闭环'], steps=['逐项完成更新并上传证据，完成后关闭变更'], basis='鄂尔多斯条例 §29；AQ/T 3034-2022 4.15', assignee='变更发起人', sort_order=1))
    for d in con.execute("SELECT * FROM duties WHERE status='逾期'"):
        alerts.append(dict(uid=f"d2-duty-{d['id']}", ts=D(0) + ' 08:00', level='L1', dim='D2', area='全厂', title=f"履职逾期：{d['role']} — {d['item']}（应于 {d['due']} 完成）", detail='履职记录未按期提交，影响包保责任制履职考核。', causes=['履职任务逾期'], steps=['立即补交履职记录与证据'], basis='应急厅〔2021〕12 号 包保责任制', assignee=d['role'], sort_order=3))
    docs = [dict(r) for r in con.execute('SELECT * FROM major_docs')]
    missing_docs = [d['item'] for d in docs if not d['has']]
    if missing_docs:
        alerts.append(dict(uid='d2-major-docs', ts=D(0) + ' 08:00', level='L2', dim='D2', area='LQ', title=f'重大危险源档案完整率 {len(docs) - len(missing_docs)}/{len(docs)}，缺 {len(missing_docs)} 项', detail='缺失项：' + '；'.join(missing_docs), causes=['档案 11 项未齐备（40 号令 §22）'], steps=['补建缺失档案并上传原件扫描件', '复核备案材料一致性'], basis='危险化学品重大危险源监督管理暂行规定 §22', assignee='重大危险源包保技术负责人', sort_order=2))
    for r in con.execute('SELECT * FROM redlines WHERE triggered=1'):
        alerts.append(dict(uid=f"d2-rl-{r['id']}", ts=now_s(), level='L4', dim='D2', area='全厂', title=f"红线熔断：重大隐患判定标准第{r['clause']}条 — {r['title']}", detail=f"证据/说明：{r['evidence']}", causes=['触碰否定项（一票否决）'], steps=[r['action']], basis='安监总管三〔2017〕121 号；《安全生产法》', assignee='主要负责人', sort_order=0))
    prev = {r['uid']: dict(r) for r in con.execute('SELECT * FROM alerts')}
    uids = []
    for a in alerts:
        uids.append(a['uid'])
        old = prev.get(a['uid'])
        status = old['status'] if old and old['status'] in ('已确认', '已处置', '误报', '已验证关闭') else '待确认'
        fb = old['feedback'] if old else ''
        con.execute('INSERT INTO alerts(uid,ts,level,dim,area,title,detail,causes,basis,steps,status,feedback,assignee,sort_order)\n                       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)\n                       ON CONFLICT(uid) DO UPDATE SET ts=excluded.ts, level=excluded.level, dim=excluded.dim, area=excluded.area,\n                         title=excluded.title, detail=excluded.detail, causes=excluded.causes, basis=excluded.basis,\n                         steps=excluded.steps, status=excluded.status, assignee=excluded.assignee, sort_order=excluded.sort_order', (a['uid'], a['ts'], a['level'], a['dim'], a['area'], a['title'], a['detail'], json.dumps(a['causes'], ensure_ascii=False), a['basis'], json.dumps(a['steps'], ensure_ascii=False), status, fb, a['assignee'], a['sort_order']))
    if uids:
        q = ','.join('?' * len(uids))
        con.execute(f'DELETE FROM alerts WHERE uid NOT IN ({q})', uids)
    else:
        con.execute('DELETE FROM alerts')
    if commit:
        con.commit()
    return len(alerts)

def _alert_dict(r):
    d = dict(r)
    d['causes'] = json.loads(d['causes'] or '[]')
    d['steps'] = json.loads(d['steps'] or '[]')
    return d

def get_alerts(con, include_done=False):
    rows = [_alert_dict(r) for r in con.execute('SELECT * FROM alerts')]
    rows.sort(key=lambda a: (-LEVEL_ORDER[a['level']], a['sort_order'], a['ts']))
    if not include_done:
        rows = [a for a in rows if a['status'] not in ('误报', '已处置', '已验证关闭')]
    return rows

def compute_kpis(con):
    alerts = get_alerts(con)
    by_level = {k: 0 for k in ('L1', 'L2', 'L3', 'L4')}
    for a in alerts:
        by_level[a['level']] += 1
    due_items = []
    known_dates = missing_dates = 0
    for d in con.execute("SELECT * FROM devices WHERE status IN ('在用','备用')"):
        known_dates += int(bool(d['next_inspect']))
        missing_dates += int(not d['next_inspect'])
        if d['next_inspect']:
            nd = (date.fromisoformat(d['next_inspect']) - _today()).days
            if nd <= 30:
                due_items.append({'type': '设备检验/校验', 'obj': f"{d['name']}（{d['tag']}）", 'due': d['next_inspect'], 'days': nd, 'page': '#/devices', 'code': d['code']})
    for i in con.execute("SELECT * FROM instruments WHERE status!='报废'"):
        known_dates += int(bool(i['next_cal']))
        missing_dates += int(not i['next_cal'])
        if i['next_cal']:
            nd = (date.fromisoformat(i['next_cal']) - _today()).days
            if nd <= 30:
                due_items.append({'type': '仪表检定', 'obj': f"{i['tag']} {i['name']}", 'due': i['next_cal'], 'days': nd, 'page': '#/instruments', 'code': i['tag']})
    for g in con.execute('SELECT * FROM gds'):
        known_dates += int(bool(g['next_cal']))
        missing_dates += int(not g['next_cal'])
        if not g['next_cal']:
            continue
        nd = (date.fromisoformat(g['next_cal']) - _today()).days
        if nd <= 30:
            due_items.append({'type': 'GDS 检定', 'obj': f"{g['tag']} {g['medium']}", 'due': g['next_cal'], 'days': nd, 'page': '#/instruments', 'code': g['tag']})
    for l in con.execute('SELECT * FROM sif_loops'):
        known_dates += int(bool(l['next_test']))
        missing_dates += int(not l['next_test'])
        if not l['next_test']:
            continue
        nd = (date.fromisoformat(l['next_test']) - _today()).days
        if nd <= 30:
            due_items.append({'type': 'SIF 检验测试', 'obj': f"{l['loop_id']} {l['desc']}", 'due': l['next_test'], 'days': nd, 'page': '#/instruments', 'code': l['loop_id']})
    due_items.sort(key=lambda x: x['days'])
    changes = [dict(r) for r in con.execute('SELECT * FROM changes')]
    open_changes = [c for c in changes if c['status'] not in ('已关闭', '已取消')]
    broken = 0
    for c in open_changes:
        nodes = json.loads(c['nodes'])
        done = {n['key']: n['done'] for n in nodes}
        if not done.get('risk', False) and (done.get('ctrl') or done.get('approve') or done.get('impl') or done.get('accept')):
            broken += 1
    closed_rate = (len(changes) - len(open_changes)) / len(changes) * 100 if changes else 100
    rl = [dict(r) for r in con.execute('SELECT * FROM redlines')]
    triggered_rl = [r for r in rl if r['triggered']]
    deductions = []
    for a in alerts:
        if a['level'] == 'L3' and a['dim'] in ('D4', 'D3'):
            deductions.append({'item': a['title'], 'pts': 2, 'reason': 'L3 预警'})
    for c in open_changes:
        nodes = json.loads(c['nodes'])
        done = {n['key']: n['done'] for n in nodes}
        if not done.get('risk', False) and (done.get('ctrl') or done.get('approve') or done.get('impl') or done.get('accept')):
            deductions.append({'item': f"变更程序断链 {c['id']}（未评估即实施）", 'pts': 3, 'reason': '程序缺失'})
    for d in con.execute("SELECT * FROM duties WHERE status='逾期'"):
        deductions.append({'item': f"履职逾期：{d['role']} {d['item']}", 'pts': 2, 'reason': '过程项'})
    docs = [dict(r) for r in con.execute('SELECT * FROM major_docs')]
    miss_docs = [d for d in docs if not d['has']]
    if miss_docs:
        deductions.append({'item': f'重大危险源档案缺 {len(miss_docs)} 项', 'pts': 1 * len(miss_docs), 'reason': '一致性'})
    loops = [dict(r) for r in con.execute('SELECT * FROM sif_loops')]
    rate = _loop_rate(loops)
    idx = max(0.0, 100 - sum((d['pts'] for d in deductions)))
    state = '不合规（红线）' if triggered_rl else '合规'
    devs = [dict(r) for r in con.execute('SELECT * FROM devices')]
    good = [d for d in devs if d['status'] in ('在用', '备用') and d['health'] >= 80]
    active = [d for d in devs if d['status'] in ('在用', '备用')]
    dev_ok = len(good) / len(active) * 100 if active else 100
    ins = [dict(r) for r in con.execute('SELECT * FROM instruments')]
    ins_due = len([i for i in ins if i.get('next_cal') and (date.fromisoformat(i['next_cal']) - _today()).days <= 30])
    bypass = [l for l in loops if l['status'] == '旁路中']
    bypass_over = 0
    for l in bypass:
        try:
            if datetime.strptime(l['bypass_until'][:16], '%Y-%m-%d %H:%M') < datetime.now():
                bypass_over += 1
        except Exception:
            pass
    duties = [dict(r) for r in con.execute('SELECT * FROM duties')]
    duty_rate = len([d for d in duties if d['status'] == '已完成']) / len(duties) * 100 if duties else 100
    defects_open = sum((d['defects_open'] or 0 for d in devs))
    defects_total = sum((d['defects_total'] or 0 for d in devs))
    hazard_rate = (defects_total - defects_open) / defects_total * 100 if defects_total else 100
    return {'today': _today().isoformat(), 'compliance': {'state': state, 'triggered': len(triggered_rl), 'index': round(idx, 1), 'index_display': 'C-熔断' if triggered_rl else f'{idx:.1f}', 'deductions': deductions}, 'alerts_total': len(alerts), 'alerts_by_level': by_level, 'known_dates': known_dates, 'missing_dates': missing_dates, 'due30': len(due_items), 'due_items': due_items, 'due_overdue': sum((1 for i in due_items if i['days'] < 0)), 'changes_open': len(open_changes), 'changes_broken': broken, 'redline_total': len(rl), 'redline_triggered': len(triggered_rl), 'metrics': [{'key': 'dev', 'label': '设备完好率', 'value': f'{dev_ok:.1f}%', 'tone': 'green' if dev_ok >= 98 else 'orange'}, {'key': 'ins', 'label': '仪表检定到期', 'value': str(ins_due) if any((i['next_cal'] for i in ins)) else '待补日期', 'tone': 'gold' if ins_due or not all((i['next_cal'] for i in ins)) else 'green'}, {'key': 'bypass', 'label': 'SIS 旁路', 'value': '待核实' if rate is None else f'{len(bypass)} 条' + ('（超期）' if bypass_over else ''), 'tone': 'gold' if rate is None else 'red' if bypass_over else 'teal'}, {'key': 'change', 'label': '变更闭环率', 'value': f'{closed_rate:.0f}%', 'tone': 'purple'}, {'key': 'hazard', 'label': '缺陷闭环率', 'value': f'{hazard_rate:.0f}%' if defects_total else '待关联', 'tone': 'blue'}, {'key': 'lock', 'label': '联锁投用率', 'value': f'{rate:.1f}%' if rate is not None else '待核实', 'tone': 'gold' if rate is None else 'teal' if rate >= 95 else 'red'}], 'lock_rate': round(rate, 1) if rate is not None else None, 'duty_rate': round(duty_rate, 1)}

def compute_areas(con):
    alerts = get_alerts(con)
    out = []
    assets_by_area = {}
    for d in con.execute('SELECT code,tag,name,category,sub,area,health,next_inspect,status FROM devices'):
        dd = dict(d)
        dd['days_left'] = (date.fromisoformat(dd['next_inspect']) - _today()).days if dd.get('next_inspect') else None
        assets_by_area.setdefault(dd['area'], []).append(dd)
    areas = [dict(r) for r in con.execute('SELECT * FROM areas')]
    extras = {'YS': ('干燥盐工段', 0, 28, 13, 4.5), 'JZ': ('精制工段', 17, 28, 10, 4), 'ZN': ('铸钠工段', 30, 28, 10, 4), 'DD': ('断电工段', 0, 42, 13, 3.5), 'CZ': ('充装工段', 17, 42, 10, 4)}
    for code, (name, x, z, w, h) in extras.items():
        if code in assets_by_area and (not any((a['code'] == code for a in areas))):
            areas.append(dict(code=code, name=name, static_level=0, note='台账未提供静态风险等级', x=x, z=z, w=w, d=6, h=h, kind=AREA_KINDS[code]))
    for a in areas:
        lvl = a['static_level']
        reasons = ['静态风险：' + a['note']]
        max_dyn = 4
        for al in alerts:
            if al['area'] == a['code'] and al['dim'] in ('D4', 'D1', 'D3'):
                if LEVEL_ORDER[al['level']] >= 3:
                    max_dyn = min(max_dyn, 1 if al['level'] == 'L4' else 2)
                    reasons.append(f"{al['level']} 预警：{al['title']}")
                elif LEVEL_ORDER[al['level']] == 2:
                    max_dyn = min(max_dyn, 3)
        lvl = min(lvl, max_dyn) if lvl else max_dyn if max_dyn < 4 else 0
        if lvl != a['static_level']:
            reasons.append('动态修正：实时预警上调风险等级')
        kind = a['kind'] if 'kind' in a.keys() and a['kind'] else AREA_KINDS.get(a['code'], 'generic')
        out.append({'code': a['code'], 'name': a['name'], 'level': lvl, 'static_level': a['static_level'], 'reasons': reasons, 'x': a['x'], 'z': a['z'], 'w': a['w'], 'd': a['d'], 'h': a['h'], 'note': a['note'], 'kind': kind, 'assets': assets_by_area.get(a['code'], [])})
    return out

@app.get('/api/overview')
def api_overview():
    con = get_db()
    try:
        k = compute_kpis(con)
        alerts = get_alerts(con)
        _d4_rows, _d4_mode, _d4_第三方 = load_d4_source(con)
        stats, _ = compute_d4(con, _d4_rows, _d4_mode)
        areas = compute_areas(con)

        def _r(v, n):
            return round(v, n) if v is not None else None
        tr = stats['power']
        trend = {'dates': [p['date'][5:] for p in tr['series']], 'values': [_r(p['value'], 1) for p in tr['series']], 'median': _r(tr['median'], 1), 'mad': _r(tr['mad'], 2), 'band': [_r(tr['median'] - 2.5 * 1.4826 * tr['mad'], 1) if tr['median'] is not None and tr['mad'] is not None else None, _r(tr['median'] + 2.5 * 1.4826 * tr['mad'], 1) if tr['median'] is not None and tr['mad'] is not None else None], 'anomalies': [{'date': p['date'][5:], 'value': _r(p['value'], 1), 'z': _r(p['z'], 1)} for p in tr['points'] if abs(p['z']) >= 2.5], 'label': tr['label'], 'unit': tr['unit']}
        reports = _d4_rows[-7:]
        recent = [{'date': r['date'], 'shift': r['shift'], 'output_t': r['output_t'], 'power_pt': _r(r['power_pt'], 1), 'steam_pt': _r(r['steam_pt'], 3), 'salt_pt': _r(r['salt_pt'], 3), 'water_pt': _r(r['water_pt'], 2), 'nitrogen_pt': _r(r.get('nitrogen_pt'), 3), 'eff': r['current_eff'], 'volt': r['cell_voltage']} for r in reversed(reports)]
        return {'kpis': k, 'alerts': alerts, 'trend': trend, 'areas': areas, 'recent_reports': recent, 'model_url': cfg_get(con, 'plant_model_url', ''), 'd4_第三方': _d4_第三方}
    finally:
        con.close()

@app.get('/api/devices')
def api_devices(level: str='', status: str='', q: str='', category: str='', area: str=''):
    con = get_db()
    try:
        sql = 'SELECT * FROM devices WHERE 1=1'
        args = []
        if level:
            sql += ' AND level=?'
            args.append(level)
        if status:
            sql += ' AND status=?'
            args.append(status)
        if category:
            sql += ' AND category=?'
            args.append(category)
        if area:
            sql += ' AND area=?'
            args.append(area)
        if q:
            sql += ' AND (code LIKE ? OR name LIKE ? OR tag LIKE ? OR sub LIKE ?)'
            args += [f'%{q}%'] * 4
        sql += " ORDER BY CASE level WHEN 'A' THEN 0 WHEN 'B' THEN 1 ELSE 2 END, code"
        rows = []
        for r in con.execute(sql, args):
            d = dict(r)
            d['days_left'] = (date.fromisoformat(d['next_inspect']) - _today()).days if d['next_inspect'] else None
            d['stages_done'] = sum((1 for s in json.loads(d['stages']) if s['done']))
            st = json.loads(d['stages'])
            d['stages'] = st
            del d['stages']
            d['completeness'] = round(sum((1 for s in st if s['done'])) / 8 * 100)
            rows.append(d)
        types = [r['category'] for r in con.execute('SELECT DISTINCT category FROM devices')]
        counts = {r['category']: r['c'] for r in con.execute('SELECT category, COUNT(*) c FROM devices GROUP BY category')}
        return {'items': rows, 'categories': types, 'counts': counts}
    finally:
        con.close()

@app.get('/api/devices/{code}')
def api_device_detail(code: str):
    con = get_db()
    try:
        r = con.execute('SELECT * FROM devices WHERE code=?', (code,)).fetchone()
        if not r:
            raise HTTPException(404, '设备不存在')
        d = dict(r)
        d['days_left'] = (date.fromisoformat(d['next_inspect']) - _today()).days if d.get('next_inspect') else None
        d['stages'] = json.loads(d['stages'])
        ins_all = [dict(i) for i in con.execute('SELECT tag,name,type,loop,system,next_cal,status FROM instruments WHERE area=?', (d['area'],))]
        ins_all.sort(key=lambda i: 0 if d['tag'] in (i['loop'] or '') else 1)
        d['instruments'] = ins_all[:6]
        alerts = [a for a in get_alerts(con, include_done=True) if d['code'] in a['detail'] or d['tag'] in a['title'] or d['tag'] in a['detail']]
        d['alerts'] = alerts
        d['health_breakdown'] = _health_breakdown(d)
        _att = [dict(x) for x in con.execute('SELECT code,name,tag,sub,level,status,health,next_inspect FROM devices WHERE host_code=?', (code,))]
        for _a in _att:
            _a['days_left'] = (date.fromisoformat(_a['next_inspect']) - _today()).days if _a.get('next_inspect') else None
        d['safety_attachments'] = _att
        d['host'] = None
        if d.get('host_code'):
            _h = con.execute('SELECT code,name,tag FROM devices WHERE code=?', (d['host_code'],)).fetchone()
            if _h:
                d['host'] = dict(_h)
        try:
            d['history'] = [dict(x) for x in con.execute('SELECT ts,action,target,detail FROM audit_log WHERE target=? ORDER BY id DESC LIMIT 30', (code,))]
        except Exception:
            d['history'] = []
        d['attachment'], remote = (None, [])
        d['history'] = sorted(d['history'] + remote, key=lambda item: item['ts'] or '', reverse=True)[:50]
        return d
    finally:
        con.close()

def _audit(con, body, action, target, detail):
    actor = ((body or {}).get('actor') or '界面操作（本地）').strip() or '界面操作（本地）'
    con.execute('INSERT INTO audit_log(ts,actor,action,target,detail) VALUES(?,?,?,?,?)', (now_s(), actor, action, target, detail))

def _req_date(body, field, label):
    raw = str((body or {}).get(field) or '').strip()
    if not raw:
        raise HTTPException(400, f'请填写{label}')
    try:
        return date.fromisoformat(raw[:10])
    except ValueError:
        raise HTTPException(400, f'{label}格式应为 YYYY-MM-DD')

def _opt_date(body, field):
    raw = str((body or {}).get(field) or '').strip()
    if not raw:
        return _today()
    try:
        return date.fromisoformat(raw[:10])
    except ValueError:
        raise HTTPException(400, f'{field}格式应为 YYYY-MM-DD')

def _add_months(d, n):
    import calendar as _cal
    m = d.month - 1 + int(n)
    y = d.year + m // 12
    mo = m % 12 + 1
    day = min(d.day, _cal.monthrange(y, mo)[1])
    return date(y, mo, day)

def _health_formula(d, days_left=None):
    stages = d.get('stages')
    if isinstance(stages, str):
        stages = json.loads(stages or '[]')
    done = sum((1 for s in stages or [] if s.get('done'))) if stages else 0
    ded = []
    if d.get('defects_open'):
        ded.append({'item': f"未闭环缺陷 {d['defects_open']} 项", 'pts': 8 * int(d['defects_open'])})
    miss = 8 - done
    if stages and miss:
        ded.append({'item': f'档案证据缺失 {miss} 阶段', 'pts': 2 * miss})
    if d.get('seal_limit') and (d.get('seal_hours') or 0) > d['seal_limit']:
        ded.append({'item': f"易损件运行 {int(d['seal_hours'])}h 超建议 {int(d['seal_limit'])}h", 'pts': 6})
    if days_left is not None:
        if days_left < 0:
            ded.append({'item': f'检验已超期 {abs(days_left)} 天', 'pts': 5})
        elif days_left <= 30:
            ded.append({'item': f'距下次检验 {days_left} 天', 'pts': 2})
    val = max(5, min(100, 100 - sum((x['pts'] for x in ded))))
    return {'value': val, 'source': '公式重算', 'deductions': ded}

def _health_breakdown(d):
    days_left = None
    if d.get('next_inspect'):
        try:
            days_left = (date.fromisoformat(d['next_inspect']) - _today()).days
        except ValueError:
            days_left = None
    if d.get('health_formula'):
        bf = _health_formula(d, days_left)
        bf['note'] = '登记处置后按公开公式实时重算：100 − 缺陷·8 − 缺证据·2/阶段 − 易损件超限·6 − 超期·5 / 临期·2。'
        return bf
    stages = d.get('stages')
    if isinstance(stages, str):
        stages = json.loads(stages or '[]')
    factors = []
    if d.get('defects_open'):
        factors.append(f"未闭环缺陷 {d['defects_open']} 项")
    if stages:
        miss = [s['name'] for s in stages if not s.get('done')]
        if miss:
            factors.append('证据缺失阶段：' + '、'.join(miss))
    if d.get('seal_limit') and (d.get('seal_hours') or 0) > d['seal_limit']:
        factors.append(f"易损件运行 {int(d['seal_hours'])}h 超建议 {int(d['seal_limit'])}h")
    if days_left is not None and days_left <= 30:
        factors.append(f'距下次检验 {days_left} 天' if days_left >= 0 else f'检验已超期 {abs(days_left)} 天')
    return {'value': d.get('health'), 'source': '基线评测值', 'factors': factors, 'note': '种子/导入时的基线评测值（构成未公开）；在详情页登记处置后切换为公开公式重算。', 'deductions': []}

def _device_row(con, code):
    r = con.execute('SELECT * FROM devices WHERE code=?', (code,)).fetchone()
    if not r:
        raise HTTPException(404, '设备不存在')
    return r

def _recompute_health(con, row):
    d = dict(row)
    days_left = (date.fromisoformat(d['next_inspect']) - _today()).days if d.get('next_inspect') else None
    val = _health_formula(d, days_left)['value']
    con.execute('UPDATE devices SET health=?, health_formula=1 WHERE code=?', (val, d['code']))
    return val

def _device_summary(con, code):
    d = dict(_device_row(con, code))
    stages = json.loads(d['stages'] or '[]')
    d['days_left'] = (date.fromisoformat(d['next_inspect']) - _today()).days if d.get('next_inspect') else None
    d['completeness'] = round(sum((1 for s in stages if s.get('done'))) / 8 * 100)
    d['health_breakdown'] = _health_breakdown(d)
    return d

@app.post('/api/devices/{code}/inspections')
def api_device_inspect(code: str, body: dict=Body(...)):
    con = get_db()
    try:
        row = _device_row(con, code)
        idate = _req_date(body, 'inspect_date', '检验日期')
        result = str(body.get('result') or '合格').strip()
        if result not in ('合格', '不合格'):
            raise HTTPException(400, '检验结论只能填「合格」或「不合格」')
        cert = str(body.get('cert_no') or '').strip()
        cycle = int(row['inspect_cycle_days'] or 365)
        nextd = idate + timedelta(days=cycle)
        stages = json.loads(row['stages'] or '[]')
        if len(stages) > 5:
            stages[5]['done'] = True
            stages[5]['date'] = idate.isoformat()
            if cert:
                stages[5]['doc'] = cert
        if result == '合格':
            con.execute('UPDATE devices SET last_inspect=?, next_inspect=?, stages=? WHERE code=?', (idate.isoformat(), nextd.isoformat(), json.dumps(stages, ensure_ascii=False), code))
            detail = f"{idate.isoformat()} 结论合格，证书 {cert or '未填'}，下次检验 {nextd.isoformat()}"
        else:
            con.execute('UPDATE devices SET last_inspect=?, stages=? WHERE code=?', (idate.isoformat(), json.dumps(stages, ensure_ascii=False), code))
            detail = f"{idate.isoformat()} 结论不合格，证书 {cert or '未填'}，下次检验日期不变（{row['next_inspect']}）"
        _audit(con, body, '登记检验', code, detail)
        _recompute_health(con, _device_row(con, code))
        con.commit()
        run_analysis(con)
        s = _device_summary(con, code)
        return {'ok': True, 'code': code, 'result': result, 'last_inspect': s['last_inspect'], 'next_inspect': s['next_inspect'], 'days_left': s['days_left'], 'completeness': s['completeness'], 'health': s['health'], 'health_breakdown': s['health_breakdown']}
    finally:
        con.close()

@app.post('/api/devices/{code}/stages/{idx}/evidence')
def api_device_evidence(code: str, idx: int, body: dict=Body(...)):
    con = get_db()
    try:
        row = _device_row(con, code)
        if idx < 0 or idx > 7:
            raise HTTPException(400, '阶段序号应为 0–7')
        stages = json.loads(row['stages'] or '[]')
        if idx >= len(stages):
            raise HTTPException(400, '该设备没有此阶段记录')
        doc_no = str(body.get('doc_no') or '').strip()
        if not doc_no:
            raise HTTPException(400, '请填写证据文号/证书号')
        edate = _opt_date(body, 'evidence_date')
        handler = str(body.get('handler') or '').strip()
        stages[idx]['done'] = True
        stages[idx]['date'] = edate.isoformat()
        stages[idx]['doc'] = doc_no
        if handler:
            stages[idx]['handler'] = handler
        con.execute('UPDATE devices SET stages=? WHERE code=?', (json.dumps(stages, ensure_ascii=False), code))
        _audit(con, body, '补录证据', code, f"阶段{idx + 1} {stages[idx].get('name', '')} 文号 {doc_no} 日期 {edate.isoformat()}" + (f' 经办 {handler}' if handler else ''))
        _recompute_health(con, _device_row(con, code))
        con.commit()
        run_analysis(con)
        s = _device_summary(con, code)
        return {'ok': True, 'code': code, 'stage': idx, 'completeness': s['completeness'], 'health': s['health'], 'health_breakdown': s['health_breakdown']}
    finally:
        con.close()

@app.post('/api/devices/{code}/defects/close')
def api_device_defect_close(code: str, body: dict=Body(...)):
    con = get_db()
    try:
        row = _device_row(con, code)
        open_n = int(row['defects_open'] or 0)
        if open_n <= 0:
            raise HTTPException(400, '该设备当前没有未闭环缺陷')
        measure = str(body.get('measure') or '').strip()
        if not measure:
            raise HTTPException(400, '请填写处置措施')
        acceptor = str(body.get('acceptor') or '').strip()
        cdate = _opt_date(body, 'close_date')
        new_open = open_n - 1
        note = '' if new_open == 0 else row['defect_note'] or ''
        con.execute('UPDATE devices SET defects_open=?, defect_note=? WHERE code=?', (new_open, note, code))
        _audit(con, body, '关闭缺陷', code, f'{cdate.isoformat()} 处置：{measure}' + (f' 验收人：{acceptor}' if acceptor else '') + f'（未闭环 {open_n}→{new_open}）')
        _recompute_health(con, _device_row(con, code))
        con.commit()
        run_analysis(con)
        s = _device_summary(con, code)
        return {'ok': True, 'code': code, 'defects_open': new_open, 'health': s['health'], 'health_breakdown': s['health_breakdown']}
    finally:
        con.close()

@app.post('/api/devices/{code}/update')
def api_device_update(code: str, body: dict=Body(...)):
    con = get_db()
    try:
        row = _device_row(con, code)
        sets, vals, notes = ([], [], [])
        for field, label in (('run_hours', '累计运行小时'), ('seal_hours', '易损件运行小时'), ('spare_stock', '备件库存')):
            if field in body and body.get(field) is not None and (str(body.get(field)).strip() != ''):
                try:
                    v = float(body[field])
                except (TypeError, ValueError):
                    raise HTTPException(400, f'{label}应为数字')
                if v < 0:
                    raise HTTPException(400, f'{label}不能为负数')
                sets.append(f'{field}=?')
                vals.append(int(v) if field == 'spare_stock' else v)
                notes.append(f'{label}={(int(v) if v == int(v) else v)}')
        if body.get('status'):
            st = str(body['status']).strip()
            if st not in ('在用', '备用', '停用', '报废'):
                raise HTTPException(400, '状态只能填 在用/备用/停用/报废')
            if st in ('停用', '报废'):
                cid = str(body.get('change_id') or '').strip()
                if not cid or not con.execute('SELECT 1 FROM changes WHERE id=?', (cid,)).fetchone():
                    raise HTTPException(400, '停用/报废必须关联已存在的变更单：请先在变更与合规图谱发起 MOC，并填写变更单号')
                notes.append(f'关联变更 {cid}')
            sets.append('status=?')
            vals.append(st)
            notes.append(f'状态={st}')
        if not sets:
            raise HTTPException(400, '没有可更新的内容')
        con.execute(f"UPDATE devices SET {','.join(sets)} WHERE code=?", (*vals, code))
        _audit(con, body, '运行状态更新', code, '；'.join(notes))
        _recompute_health(con, _device_row(con, code))
        con.commit()
        run_analysis(con)
        s = _device_summary(con, code)
        return {'ok': True, 'code': code, 'status': s['status'], 'run_hours': s['run_hours'], 'seal_hours': s['seal_hours'], 'spare_stock': s['spare_stock'], 'health': s['health']}
    finally:
        con.close()

@app.get('/api/instruments')
def api_instruments():
    con = get_db()
    try:
        ins = []
        for r in con.execute('SELECT * FROM instruments ORDER BY next_cal'):
            d = dict(r)
            d['days_left'] = (date.fromisoformat(d['next_cal']) - _today()).days if d.get('next_cal') else None
            ins.append(d)
        loops = []
        for r in con.execute('SELECT * FROM sif_loops'):
            d = dict(r)
            d['days_left'] = (date.fromisoformat(d['next_test']) - _today()).days if d.get('next_test') else None
            loops.append(d)
        gds = []
        for r in con.execute('SELECT * FROM gds ORDER BY next_cal'):
            d = dict(r)
            d['days_left'] = (date.fromisoformat(d['next_cal']) - _today()).days if d.get('next_cal') else None
            gds.append(d)
        total = len(loops)
        in_use = len([l for l in loops if l['status'] == '投用'])
        bypass = [l for l in loops if l['status'] == '旁路中']
        rate = _loop_rate(loops)
        test_rate = len([l for l in loops if l['status'] == '投用' and l['days_left'] is not None and (l['days_left'] >= 0)]) / max(1, in_use) * 100
        if rate is None or not in_use or any((l['days_left'] is None for l in loops if l['status'] == '投用')):
            test_rate = None
        stats = {'total': total, 'in_use': in_use, 'bypass': len(bypass), 'missing_cal': sum((not i['next_cal'] for i in ins + gds)), 'rate': round(rate, 1) if rate is not None else None, 'test_rate': round(test_rate, 1) if test_rate is not None else None, 'strong': len([i for i in ins if i['is_strong']]), 'due30': len([i for i in ins if i['days_left'] is not None and i['days_left'] <= 30]) + len([g for g in gds if g['days_left'] is not None and g['days_left'] <= 30])}
        return {'instruments': ins, 'loops': loops, 'gds': gds, 'stats': stats, 'audit': [dict(x) for x in con.execute('SELECT ts,action,target,detail FROM audit_log ORDER BY id DESC LIMIT 300')]}
    finally:
        con.close()

def _sif_row(con, loop_id):
    r = con.execute('SELECT * FROM sif_loops WHERE loop_id=?', (loop_id,)).fetchone()
    if not r:
        raise HTTPException(404, 'SIF 回路不存在')
    return r

def _parse_until(body):
    raw = str((body or {}).get('until') or '').strip().replace('T', ' ')
    if not raw:
        raise HTTPException(400, '请填写旁路恢复时限')
    for fmt in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M', '%Y-%m-%d'):
        try:
            dt = datetime.strptime(raw, fmt)
            if fmt == '%Y-%m-%d':
                dt = dt.replace(hour=23, minute=59)
            return dt
        except ValueError:
            continue
    raise HTTPException(400, '恢复时限格式应为 YYYY-MM-DD HH:MM')

@app.post('/api/sif/{loop_id}/test')
def api_sif_test(loop_id: str, body: dict=Body(...)):
    con = get_db()
    try:
        row = _sif_row(con, loop_id)
        tdate = _req_date(body, 'test_date', '测试日期')
        result = str(body.get('result') or '合格').strip()
        if result not in ('合格', '不合格'):
            raise HTTPException(400, '测试结论只能填「合格」或「不合格」')
        tester = str(body.get('tester') or '').strip()
        cycle = int(row['test_cycle_days'] or 180)
        nextd = tdate + timedelta(days=cycle)
        con.execute('UPDATE sif_loops SET last_test=?, next_test=? WHERE loop_id=?', (tdate.isoformat(), nextd.isoformat(), loop_id))
        _audit(con, body, '登记功能测试', loop_id, f'{tdate.isoformat()} 结论{result}' + (f' 测试人 {tester}' if tester else '') + f'，下次检验测试 {nextd.isoformat()}')
        con.commit()
        run_analysis(con)
        return {'ok': True, 'loop_id': loop_id, 'result': result, 'last_test': tdate.isoformat(), 'next_test': nextd.isoformat()}
    finally:
        con.close()

@app.post('/api/sif/{loop_id}/restore')
def api_sif_restore(loop_id: str, body: dict=Body({})):
    con = get_db()
    try:
        row = _sif_row(con, loop_id)
        if row['status'] != '旁路中':
            return {'ok': True, 'loop_id': loop_id, 'already': True, 'status': row['status']}
        con.execute("UPDATE sif_loops SET status='投用', bypass_until=NULL, bypass_approved=NULL WHERE loop_id=?", (loop_id,))
        _audit(con, body, '恢复投用', loop_id, f"旁路审批单 {row['bypass_approved'] or '（无）'} 已到期恢复，联锁重新投用")
        con.commit()
        run_analysis(con)
        return {'ok': True, 'loop_id': loop_id, 'status': '投用'}
    finally:
        con.close()

@app.post('/api/sif/{loop_id}/bypass')
def api_sif_bypass(loop_id: str, body: dict=Body(...)):
    con = get_db()
    try:
        row = _sif_row(con, loop_id)
        if row['status'] == '旁路中':
            raise HTTPException(400, f"{loop_id} 已在旁路中（审批 {row['bypass_approved']}，恢复时限 {row['bypass_until']}），请先恢复投用")
        approval = str(body.get('approval') or '').strip()
        if not approval:
            raise HTTPException(400, '申请旁路必须填写审批单号')
        until = _parse_until(body)
        if until <= datetime.now():
            raise HTTPException(400, '恢复时限必须晚于当前时间')
        reason = str(body.get('reason') or '').strip()
        until_s = until.strftime('%Y-%m-%d %H:%M')
        con.execute("UPDATE sif_loops SET status='旁路中', bypass_approved=?, bypass_until=? WHERE loop_id=?", (approval, until_s, loop_id))
        _audit(con, body, '申请旁路', loop_id, f'审批单 {approval}，恢复时限 {until_s}' + (f'，事由：{reason}' if reason else ''))
        con.commit()
        run_analysis(con)
        return {'ok': True, 'loop_id': loop_id, 'status': '旁路中', 'bypass_approved': approval, 'bypass_until': until_s}
    finally:
        con.close()

@app.post('/api/instruments/{tag}/calibration')
def api_ins_calibration(tag: str, body: dict=Body(...)):
    con = get_db()
    try:
        r = con.execute('SELECT * FROM instruments WHERE tag=?', (tag,)).fetchone()
        if not r:
            raise HTTPException(404, '仪表不存在')
        cdate = _req_date(body, 'cal_date', '检定日期')
        cert = str(body.get('cert_no') or '').strip()
        if not cert:
            raise HTTPException(400, '请填写证书编号')
        nextd = _add_months(cdate, int(r['cal_cycle_months'] or 12))
        con.execute('UPDATE instruments SET last_cal=?, next_cal=?, cert_no=? WHERE tag=?', (cdate.isoformat(), nextd.isoformat(), cert, tag))
        _audit(con, body, '登记检定', tag, f'{cdate.isoformat()} 证书 {cert}，下次检定 {nextd.isoformat()}')
        con.commit()
        run_analysis(con)
        return {'ok': True, 'tag': tag, 'last_cal': cdate.isoformat(), 'next_cal': nextd.isoformat(), 'cert_no': cert}
    finally:
        con.close()

@app.post('/api/gds/{tag}/calibration')
def api_gds_calibration(tag: str, body: dict=Body(...)):
    con = get_db()
    try:
        r = con.execute('SELECT * FROM gds WHERE tag=?', (tag,)).fetchone()
        if not r:
            raise HTTPException(404, 'GDS 点位不存在')
        cdate = _req_date(body, 'cal_date', '检定日期')
        cert = str(body.get('cert_no') or '').strip()
        nextd = _add_months(cdate, 12)
        con.execute('UPDATE gds SET last_cal=?, next_cal=? WHERE tag=?', (cdate.isoformat(), nextd.isoformat(), tag))
        _audit(con, body, '登记检定', tag, f'{cdate.isoformat()}' + (f' 证书 {cert}' if cert else '') + f'，下次检定 {nextd.isoformat()}')
        con.commit()
        run_analysis(con)
        return {'ok': True, 'tag': tag, 'last_cal': cdate.isoformat(), 'next_cal': nextd.isoformat()}
    finally:
        con.close()

@app.get('/api/compliance')
def api_compliance():
    con = get_db()
    try:
        rl = []
        for r in con.execute('SELECT * FROM redlines ORDER BY id'):
            d = dict(r)
            d['status_text'] = '已触发·熔断' if d['triggered'] else '合规' if d['judged'] else '未核验'
            rl.append(d)
        duties = [dict(r) for r in con.execute('SELECT * FROM duties ORDER BY due')]
        docs = [dict(r) for r in con.execute('SELECT * FROM major_docs ORDER BY seq')]
        k = compute_kpis(con)
        by_mode = {}
        for r in rl:
            by_mode[r['mode']] = by_mode.get(r['mode'], 0) + 1
        return {'redlines': rl, 'duties': duties, 'major_docs': docs, 'kpis': k, 'redline_modes': by_mode, 'docs_rate': round(len([d for d in docs if d['has']]) / len(docs) * 100) if docs else 0}
    finally:
        con.close()

@app.post('/api/redlines/{rid}/simulate')
def api_redline_sim(rid: int, body: dict=Body(...)):
    con = get_db()
    try:
        trig = 1 if body.get('triggered') else 0
        con.execute('UPDATE redlines SET triggered=? WHERE id=?', (trig, rid))
        con.commit()
        run_analysis(con)
        return {'ok': True, 'overview': compute_kpis(con)}
    finally:
        con.close()

@app.post('/api/duties/{did}/complete')
def api_duty_done(did: int):
    con = get_db()
    try:
        con.execute("UPDATE duties SET status='已完成', last_done=?, evidence='履职记录已补交（系统内确认）' WHERE id=?", (_today().isoformat(), did))
        con.execute('UPDATE duties SET due=? WHERE id=?', ((_today() + timedelta(days=30)).isoformat(), did))
        con.commit()
        run_analysis(con)
        return {'ok': True}
    finally:
        con.close()

@app.post('/api/major_docs/{seq}/toggle')
def api_doc_toggle(seq: int):
    con = get_db()
    try:
        r = con.execute('SELECT has FROM major_docs WHERE seq=?', (seq,)).fetchone()
        if not r:
            raise HTTPException(404, 'not found')
        new = 0 if r['has'] else 1
        con.execute('UPDATE major_docs SET has=?, updated=? WHERE seq=?', (new, _today().isoformat() if new else '', seq))
        con.commit()
        run_analysis(con)
        return {'ok': True, 'has': new}
    finally:
        con.close()

@app.get('/api/changes')
def api_changes():
    con = get_db()
    try:
        out = []
        for r in con.execute('SELECT * FROM changes ORDER BY created DESC'):
            d = dict(r)
            d['nodes'] = json.loads(d['nodes'])
            d['impacts'] = json.loads(d['impacts'])
            d['done'] = len([n for n in d['nodes'] if n['done']])
            d['total'] = len(d['nodes'])
            d['broken'] = any((not n['done'] and n['name'] == '风险评估与告知' for n in d['nodes']))
            d['unupdated'] = [i['name'] for i in d['impacts'] if not i['updated']]
            out.append(d)
        return {'items': out}
    finally:
        con.close()

@app.get('/api/graph/{cid}')
def api_graph(cid: str):
    con = get_db()
    try:
        c = con.execute('SELECT * FROM changes WHERE id=?', (cid,)).fetchone()
        if not c:
            raise HTTPException(404, '变更单不存在')
        nodes_j = json.loads(c['nodes'])
        impacts = json.loads(c['impacts'])
        nodes = []
        links = []

        def N(nid, name, cat, size=26, hollow=False, note=''):
            nodes.append({'id': nid, 'name': name, 'category': cat, 'symbolSize': size, 'hollow': hollow, 'note': note})
        N('law1', 'AQ/T 3034-2022\n§4.15 变更管理', '法规条款', 30)
        N('law2', '鄂尔多斯危化条例\n§29 变更管理程序', '法规条款', 30)
        N('ob1', '义务：变更前风险评估\n与分级审批', '合规义务', 28)
        N('ob2', '义务：变更后更新台账\n留痕并闭环', '合规义务', 28)
        N('chg', f"{c['id']}\n{c['title'][:14]}", '变更单', 44)
        links += [{'source': 'law1', 'target': 'ob1', 'label': '依据', 'lineStyle': {'color': '#2E75B6', 'width': 1.5}}, {'source': 'law2', 'target': 'ob2', 'label': '依据', 'lineStyle': {'color': '#2E75B6', 'width': 1.5}}, {'source': 'ob1', 'target': 'chg', 'label': '要求', 'lineStyle': {'color': '#0F7B7B', 'width': 1.5, 'type': 'solid'}}, {'source': 'ob2', 'target': 'chg', 'label': '要求', 'lineStyle': {'color': '#0F7B7B', 'width': 1.5, 'type': 'solid'}}]
        for n in nodes_j:
            if n['done']:
                continue
            is_risk = n['name'] == '风险评估与告知'
            cat = '断链·缺失' if is_risk else '未闭环'
            nid = 'rec_' + n['key']
            N(nid, f"{n['name']}：{('缺失' if is_risk else '未完成')}", cat, 30, hollow=True, note=n['name'])
            links.append({'source': 'chg', 'target': nid, 'label': '断链' if is_risk else '待办', 'lineStyle': {'color': '#C00000' if is_risk else '#C55A11', 'width': 2, 'type': 'dashed'}})
        for imp in impacts:
            nid = 'imp_' + hashlib.md5(imp['name'].encode()).hexdigest()[:4]
            cat = '已满足' if imp['updated'] else '未闭环'
            N(nid, imp['name'] + ('\n已更新' if imp['updated'] else '\n未更新'), cat, 26, hollow=not imp['updated'])
            links.append({'source': 'chg', 'target': nid, 'label': '影响', 'lineStyle': {'color': '#4E7A28' if imp['updated'] else '#C55A11', 'width': 1.4 if imp['updated'] else 1.8, 'type': 'solid' if imp['updated'] else 'dashed'}})
        missing = [n['name'] for n in nodes_j if not n['done']]
        unimp = [i['name'] for i in impacts if not i['updated']]
        conclusion = f"图谱自动判定：{c['id']} {('「程序断链」' if any((x == '风险评估与告知' for x in missing)) else '「进行中」')}——未完成节点 {len(missing)} 个（{'、'.join(missing)}），未同步更新 {len(unimp)} 项" + (f"（{'、'.join(unimp)}）" if unimp else '') + '。变更状态：' + c['status'] + '。'
        return {'change': {'id': c['id'], 'title': c['title'], 'type': c['type'], 'obj': c['obj'], 'status': c['status'], 'risk_level': c['risk_level'], 'applicant': c['applicant'], 'created': c['created']}, 'nodes': nodes, 'links': links, 'conclusion': conclusion, 'categories': ['法规条款', '合规义务', '变更单', '断链·缺失', '未闭环', '已满足']}
    finally:
        con.close()

@app.get('/api/warnings')
def api_warnings():
    con = get_db()
    try:
        _d4_rows, _d4_mode, _d4_第三方 = load_d4_source(con)
        stats, anomalies = compute_d4(con, _d4_rows, _d4_mode)
        _all_alerts = get_alerts(con, include_done=True)
        alerts = [a for a in _all_alerts if a['dim'] == 'D4']

        def _r(v, n):
            return round(v, n) if v is not None else None
        inds = []
        for key in [k for k in stats if not k.startswith('_')]:
            s = stats[key]
            inds.append({'key': key, 'label': s['label'], 'unit': s['unit'], 'median': _r(s['median'], 3), 'mad': _r(s['mad'], 3), 'base_days': s['base_days'], 'hard': s['hard'], 'series': [{'date': p['date'], 'value': _r(p['value'], 3)} for p in s['series']], 'points': [{'date': p['date'], 'shift': p['shift'], 'value': _r(p['value'], 3), 'median': _r(p['median'], 3), 'z': _r(p['z'], 2), 'pct': round(_pct(p['value'], p['median']), 2)} for p in s['points']]})
        k = compute_kpis(con)
        d3 = [a for a in _all_alerts if a['dim'] == 'D3']
        d1 = [a for a in _all_alerts if a['dim'] == 'D1']
        dev_stats = con.execute("SELECT COUNT(*),COUNT(NULLIF(next_inspect,'')) FROM devices").fetchone()
        _overdue = con.execute("SELECT COUNT(*) FROM duties WHERE status='逾期'").fetchone()[0]
        _missing_docs = con.execute('SELECT COUNT(*) FROM major_docs WHERE has=0').fetchone()[0]
        _d4_top = max(alerts, key=lambda a: LEVEL_ORDER.get(a['level'], 0)) if alerts else None
        dims = [{'dim': 'D1', 'name': '设备全生命周期', 'status': '关注' if d1 else '台账', 'detail': f'设备 {dev_stats[0]} 条 · {dev_stats[0] - dev_stats[1]} 条待补检验日期 · 预警 {len(d1)} 条', 'tone': 'orange'}, {'dim': 'D2', 'name': '履职与合规红线', 'status': '合规' if k['compliance']['triggered'] == 0 else '熔断', 'detail': f"红线触发 {k['compliance']['triggered']} 项；履职逾期 {_overdue} 项；重大危险源档案缺 {_missing_docs} 项；变更断链 {k.get('changes_broken', 0)} 项", 'tone': 'green' if k['compliance']['triggered'] == 0 else 'red'}, {'dim': 'D3', 'name': '仪表安全', 'status': '预警' if d3 else '待核实' if k['lock_rate'] is None else '台账', 'detail': ('联锁投用状态待核实' if k['lock_rate'] is None else f"联锁投用率 {k['lock_rate']}%") + f' · 预警 {len(d3)} 条', 'tone': 'teal'}, {'dim': 'D4', 'name': '消耗·原料·产能', 'status': '预警' if alerts else '正常', 'detail': f"数据源 {_d4_第三方['source']} · 最新 {_d4_第三方['latest_date']} · 预警 {len(alerts)} 条（最高 {_d4_top['level']}）" if _d4_top else f"数据源 {_d4_第三方['source']} · 最新 {_d4_第三方['latest_date']} · 最近3天无强偏离（基线 {_d4_第三方['days']} 天）", 'tone': 'red' if _d4_top and _d4_top['level'] in ('L4', 'L3') else 'orange' if alerts else 'green'}]
        coupling = [('D4 吨碱电耗 ↓≥5% 且产量持平 + 电流效率 ↓', '非正常节能：效率下降或计量异常', 'L2→L3', '槽压升高、槽温异常、盐水 Ca/Mg 超标、离子膜损伤、电表/产量报表错误'), ('D4 电耗 ↑ 且 蒸汽 ↑ + 产量持平', '能耗双升', 'L2', '蒸发/换热器结垢、真空度下降、冷凝水回用异常、保温失效'), ('D4 水耗 ↑ + 产量持平', '水系统异常', 'L2', '换热器内漏、循环水管网泄漏、旁滤/冷却塔效率下降'), ('D4 原盐单耗 ↑ + 产量持平', '原料效率下降', 'L2', '盐水纯度下降、副反应、计量秤偏差、原盐含水率变化'), ('D4 异常 + D1 设备缺陷 + D3 仪表偏差', '设备劣化叠加仪表失真', 'L3', '泵效下降、密封/轴承磨损，变送器漂移，控制阀卡涩'), ('D4 异常 + D2 变更未验收/旁路未审批', '违规操作后异常', 'L3', '变更对象异常、联锁旁路导致工况偏移、交接班信息缺失'), ('D3 仪表故障/检定超期 + D4 该计量点单耗突降 ≥20%', '计量失真优先', 'L2（核查类）', '表计故障、信号漂移、单位换算错误、抄表错误')]
        if _d4_mode == 'sodium' and coupling:
            coupling[0] = (coupling[0][0].replace('吨碱电耗', '吨粗钠电耗'),) + coupling[0][1:]
        reports = _d4_rows[-10:]
        return {'indicators': inds, 'alerts': alerts, 'dims': dims, 'coupling': coupling, 'reports': [{'date': r['date'], 'shift': r['shift'], 'output_t': r['output_t'], 'power_pt': _r(r['power_pt'], 1), 'steam_pt': _r(r['steam_pt'], 3), 'salt_pt': _r(r['salt_pt'], 3), 'water_pt': _r(r['water_pt'], 2), 'nitrogen_pt': _r(r.get('nitrogen_pt'), 3), 'eff': r['current_eff'], 'volt': r['cell_voltage'], 'note': r['note'], 'anom': r['date'] in anomalies} for r in reversed(reports)], '第三方': _d4_第三方, 'kpis': k}
    finally:
        con.close()

@app.post('/api/warnings/analyze')
def api_analyze():
    sync_info = {}
    con = get_db()
    try:
        n = run_analysis(con)
        k = compute_kpis(con)
        _rows, _mode, _第三方 = load_d4_source(con)
        msg = f"示例数据重新分析完成：生成 {n} 条预警（D4数据源：{_第三方['source']}，共 {_第三方['days']} 天，最新 {_第三方['latest_date']}）"
        return {'ok': True, 'count': n, 'kpis': k, 'message': msg, 'mode': _mode, 'latest_date': _第三方['latest_date'], 'analyzed_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'sync': sync_info}
    finally:
        con.close()

@app.post('/api/alerts/{uid}/feedback')
def api_feedback(uid: str, body: dict=Body(...)):
    con = get_db()
    try:
        action = body.get('action', '已确认')
        note = body.get('note', '')
        r = con.execute('SELECT * FROM alerts WHERE uid=?', (uid,)).fetchone()
        if not r:
            raise HTTPException(404, '预警不存在')
        con.execute('UPDATE alerts SET status=?, feedback=? WHERE uid=?', (action, note, uid))
        con.commit()
        return {'ok': True, 'status': action}
    finally:
        con.close()
TEMPLATE_HEADERS = ['设备编码', '设备名称', '位号', '大类', '小类', '规格型号', '制造单位', '出厂编号', '投用日期', '区域编码', '设备等级', '下次检验日期', '检验周期(天)', '健康分']
SAMPLE_ROWS = [['EQ-D-P-405', '碱液循环泵', 'P-405', '动设备', '泵', 'IH80-50-160', '湘电泵业', 'SN-2026-0101', '2026-01-10', 'DJ', 'B', '2027-01-10', '365', '95'], ['EQ-T-V-504', '液氯储罐 4#', 'V-504', '特种设备', '压力容器', 'DN3000×12000', '兰石重装', 'SN-2026-0102', '2026-02-01', 'LQ', 'A', '2027-05-01', '1095', '96']]

@app.get('/api/import/template')
def api_import_template():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(TEMPLATE_HEADERS)
    for r in SAMPLE_ROWS:
        w.writerow(r)
    data = '\ufeff' + buf.getvalue()
    return Response(content=data.encode('utf-8'), media_type='text/csv; charset=utf-8', headers={'Content-Disposition': 'attachment; filename="device_template.csv"'})

def _validate_rows(text: str):
    valid_area = {r['code'] for r in get_db().execute('SELECT code FROM areas')}
    con = get_db()
    existing = {r['code'] for r in con.execute('SELECT code FROM devices')}
    con.close()
    rd = csv.reader(io.StringIO(text.lstrip('\ufeff')))
    rows = [r for r in rd if any((c.strip() for c in r))]
    if not rows:
        return ({'error': '文件为空'}, [])
    header = [h.strip() for h in rows[0]]
    missing_h = [h for h in TEMPLATE_HEADERS if h not in header]
    if missing_h:
        return ({'error': '表头缺少字段：' + '、'.join(missing_h) + '（请重新下载模板）'}, [])
    idx = {h: header.index(h) for h in TEMPLATE_HEADERS}
    report, valid = ([], [])
    seen = set()
    for i, r in enumerate(rows[1:], start=2):

        def g(h):
            j = idx[h]
            return r[j].strip() if j < len(r) else ''
        errs, warns = ([], [])
        code = g('设备编码')
        if not code:
            errs.append('V01 必填：设备编码为空')
        if code in existing:
            errs.append('V02 唯一性：设备编码已存在')
        if code in seen:
            errs.append('V02 唯一性：文件内重复')
        seen.add(code)
        if not g('设备名称'):
            errs.append('V01 必填：设备名称为空')
        if g('区域编码') not in valid_area:
            errs.append(f"V06 关联：区域编码「{g('区域编码')}」不存在（可选：{','.join(sorted(valid_area))}）")
        if g('设备等级') not in ('A', 'B', 'C'):
            errs.append('V04 字典：设备等级必须为 A/B/C')
        if g('大类') not in ('动设备', '静设备', '特种设备', '安全附件', '电气', '仪表'):
            errs.append('V04 字典：大类不合法')
        for fld in ('投用日期', '下次检验日期'):
            try:
                date.fromisoformat(g(fld))
            except Exception:
                errs.append(f'V03 格式：{fld} 应为 YYYY-MM-DD')
        try:
            h = int(g('健康分') or '0')
            if not 0 <= h <= 100:
                errs.append('V07 范围：健康分应在 0–100')
        except ValueError:
            errs.append('V03 格式：健康分应为整数')
        try:
            c = int(g('检验周期(天)') or '365')
            if c < 30:
                warns.append('V05 逻辑：检验周期小于 30 天，请确认')
        except ValueError:
            errs.append('V03 格式：检验周期应为整数')
        report.append({'row': i, 'code': code, 'name': g('设备名称'), 'ok': not errs, 'errors': errs, 'warnings': warns})
        if not errs:
            valid.append({'code': code, 'name': g('设备名称'), 'tag': g('位号'), 'cat': g('大类'), 'sub': g('小类'), 'model': g('规格型号'), 'maker': g('制造单位'), 'serial': g('出厂编号'), 'install': g('投用日期'), 'area': g('区域编码'), 'level': g('设备等级'), 'next': g('下次检验日期'), 'cycle': int(g('检验周期(天)') or '365'), 'health': int(g('健康分') or '0') or 95})
    return (None, {'report': report, 'valid': valid, 'total': len(rows) - 1})

@app.post('/api/import/preview')
async def api_import_preview(file: UploadFile=File(...)):
    raw = await file.read()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('gbk', errors='replace')
    err, res = _validate_rows(text)
    if err:
        return {'error': err.get('error')}
    return {'filename': file.filename, 'total': res['total'], 'ok': len(res['valid']), 'failed': res['total'] - len(res['valid']), 'rows': res['report']}

@app.post('/api/import/commit')
async def api_import_commit(file: UploadFile=File(...)):
    raw = await file.read()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('gbk', errors='replace')
    err, res = _validate_rows(text)
    if err:
        return {'error': err.get('error')}
    con = get_db()
    try:
        n = 0
        for v in res['valid']:
            dates = [D(-400), D(-380), D(-360), v['install'], D(-30), D(-60), '', '']
            con.execute('INSERT INTO devices(code,name,tag,category,sub,model,maker,serial,install_date,area,is_special,is_major,is_chlorine,\n                           level,status,health,last_inspect,next_inspect,inspect_cycle_days,run_hours,seal_limit,seal_hours,spare_name,\n                           spare_stock,spare_safe,stages,defects_open,defects_total,defect_note)\n                           VALUES(' + ','.join(['?'] * 29) + ')', (v['code'], v['name'], v['tag'], v['cat'], v['sub'], v['model'], v['maker'], v['serial'], v['install'], v['area'], 1 if v['cat'] == '特种设备' else 0, 0, 0, v['level'], '在用', v['health'], (TODAY - timedelta(days=v['cycle'] - 5)).isoformat(), v['next'], v['cycle'], 100, 0, 0, '—', 0, 0, _stages(5, dates, '', [1, 4]), 0, 0, ''))
            n += 1
        con.execute('INSERT INTO import_log(ts,filename,total,ok,failed,report) VALUES(?,?,?,?,?,?)', (now_s(), file.filename or 'upload.csv', res['total'], n, res['total'] - n, json.dumps(res['report'], ensure_ascii=False)))
        con.commit()
        run_analysis(con)
        return {'ok': True, 'imported': n, 'failed': res['total'] - n, 'rows': res['report']}
    finally:
        con.close()

@app.get('/api/import/logs')
def api_import_logs():
    con = get_db()
    try:
        return {'items': [dict(r) for r in con.execute('SELECT id,ts,filename,total,ok,failed FROM import_log ORDER BY id DESC LIMIT 10')]}
    finally:
        con.close()
DCS_POINTS = [{'point': '电表有功电量（班次合计）', 'field': 'power_kwh', 'unit': 'kWh', 'note': '吨碱电耗 = 电量 / 产量，由系统计算'}, {'point': '电解槽平均槽压', 'field': 'cell_voltage', 'unit': 'V', 'note': 'D4 电流效率/槽压联动核查项'}, {'point': '电流效率（化验/计算值）', 'field': 'current_eff', 'unit': '%', 'note': '低于硬限 93.5% 判偏离'}, {'point': '蒸汽流量累计', 'field': 'steam_t', 'unit': 't', 'note': '吨碱蒸汽耗分母为当班产量'}, {'point': '原盐皮带秤累计', 'field': 'salt_t', 'unit': 't', 'note': '吨碱原盐耗分母为当班产量'}, {'point': '循环水耗累计', 'field': 'water_m3', 'unit': 'm³', 'note': '仅查上升方向'}]
DCS_COL_ALIASES = {'date': ('日期', 'date'), 'shift': ('班次', 'shift'), 'output_t': ('产量(t)', '产量', 'output_t'), 'power_kwh': ('电耗(kWh)', '有功电量(kWh)', '电耗', 'power_kwh'), 'steam_t': ('蒸汽(t)', '蒸汽', 'steam_t'), 'salt_t': ('原盐(t)', '原盐', 'salt_t'), 'water_m3': ('水耗(m³/t)', '水耗(m3)', '水耗', 'water_m3'), 'current_eff': ('电流效率(%)', '电流效率', 'current_eff'), 'cell_voltage': ('槽压(V)', '槽压', '平均槽压', 'cell_voltage')}

@app.get('/api/dcs/points')
def api_dcs_points():
    con = get_db()
    try:
        return {'configured': bool(cfg_get(con, 'dcs_endpoint')), 'endpoint': cfg_get(con, 'dcs_endpoint'), 'protocol': cfg_get(con, 'dcs_protocol'), 'points': DCS_POINTS, 'message': '只读通道：仅读取历史站/网关数据，绝不向 DCS/SIS 写入任何指令。当前版本以历史站 CSV 导入为落地路径，OPC UA/Modbus 实时采集按点表在部署时选型接入。'}
    finally:
        con.close()
WB_DB = DB_PATH

def _col_letter(n):
    s = ''
    while n > 0:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s

def _xlsx_bytes(headers, rows):

    def cell_xml(ci, v):
        ref = f'{_col_letter(ci)}{ri}'
        if v is None or v == '':
            return f'<c r="{ref}"/>'
        if isinstance(v, (int, float)) and (not isinstance(v, bool)):
            return f'<c r="{ref}"><v>{v}</v></c>'
        return f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{xml_escape(str(v))}</t></is></c>'
    sheet_rows = []
    for ri, row in enumerate([headers] + rows, start=1):
        sheet_rows.append('<row r="%d">%s</row>' % (ri, ''.join((cell_xml(ci, v) for ci, v in enumerate(row, start=1)))))
    sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + ''.join(sheet_rows) + '</sheetData></worksheet>'
    workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'
    rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
    root_rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    content_types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    import io as _io
    buf = _io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', root_rels)
        z.writestr('xl/workbook.xml', workbook)
        z.writestr('xl/_rels/workbook.xml.rels', rels)
        z.writestr('xl/worksheets/sheet1.xml', sheet)
    return buf.getvalue()
XLSX_CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

def _export(kind):
    con = sqlite3.connect(WB_DB, timeout=10)
    con.row_factory = sqlite3.Row
    try:
        if kind == 'devices':
            rows = con.execute('SELECT code,name,tag,category,sub,area,level,status,health,next_inspect FROM devices ORDER BY area,category,code').fetchall()
            hdrs = ['设备编码', '设备名称', '位号', '类别', '小类', '区域', '等级', '状态', '健康分', '下次检验']
            data = [[r[c] for c in r.keys()] for r in rows]
        elif kind == 'instruments':
            rows = con.execute('SELECT tag,name,type,area,loop,system,range_low,range_high,alarm_hi,alarm_lo,sil,next_cal,cert_no,status FROM instruments ORDER BY area,tag').fetchall()
            hdrs = ['位号', '名称', '类型', '区域', '所属回路', '系统', '量程下限', '量程上限', '报警高', '报警低', 'SIL', '下次检定', '证书编号', '状态']
            hdrs += ['设定值', '联锁关系']
            data = [list(r) + ['', ''] for r in rows]
            for g in con.execute('SELECT * FROM gds ORDER BY area, tag'):
                data.append([g['tag'], '气体探测器', g['medium'], g['area'], '', 'GDS', '', '', '', '', '', g['next_cal'], '', g['status'], g['setpoint'], g['interlock']])
        elif kind == 'daily':
            _rows = None
            _mode = None
            _srv = sys.modules.get('server') or sys.modules.get('__main__')
            if _srv is not None and hasattr(_srv, 'load_d4_source'):
                try:
                    _rows, _mode, _第三方 = _srv.load_d4_source(con)
                except Exception:
                    _rows = None
            if _rows:
                if _mode == 'sodium':
                    hdrs = ['日期', '班次', '产量', '电耗kWh/t', '原盐t/t', '氮气m³/t', '单槽槽压', '电流效率%', '备注']
                    data = [[r.get('date'), r.get('shift'), r.get('output_t'), r.get('power_pt'), r.get('salt_pt'), r.get('nitrogen_pt'), r.get('cell_voltage'), r.get('current_eff'), r.get('note') or ''] for r in _rows]
                else:
                    hdrs = ['日期', '班次', '产量', '电量', '用盐', '单槽槽压', '电流效率', '备注']
                    data = [[r.get('date'), r.get('shift'), r.get('output_t'), r.get('power_kwh'), r.get('salt_t'), r.get('cell_voltage'), r.get('current_eff'), r.get('note') or ''] for r in _rows]
            else:
                rows = con.execute('SELECT date,shift,output_t,power_kwh,salt_t,cell_voltage,current_eff,note FROM reports ORDER BY date,shift').fetchall()
                hdrs = ['日期', '班次', '产量', '电量', '用盐', '单槽槽压', '电流效率', '备注']
                data = [[r[c] for c in r.keys()] for r in rows]
        elif kind == 'events':
            hdrs = ['时间', '操作', '对象', '详情']
            data = [list(r) for r in con.execute('SELECT ts,action,target,detail FROM audit_log ORDER BY id DESC')]
        else:
            raise HTTPException(404, '未知导出类型')
    finally:
        con.close()
    return Response(_xlsx_bytes(hdrs, data), media_type=XLSX_CT, headers={'Content-Disposition': f'attachment; filename="{kind}.xlsx"'})
app.get('/api/export/{kind}.xlsx')(_export)
init_db()
_db = get_db()
run_analysis(_db)
_db.close()

async def handle(payload):
    req = json.loads(payload)
    url = urlsplit(req['path'])
    for verb, pattern, fn in routes:
        m = pattern.fullmatch(url.path)
        if verb != req['method'] or not m:
            continue
        kwargs = {k: unquote(v) for k, v in m.groupdict().items()}
        if fn is api_devices:
            kwargs.update({k: v for k, v in parse_qsl(url.query) if k in ('area', 'level', 'category', 'status', 'q')})
        for k, typ in fn.__annotations__.items():
            if typ is int and k in kwargs:
                kwargs[k] = int(kwargs[k])
            if k == 'body':
                kwargs[k] = req.get('body') or {}
            if k == 'file':
                kwargs[k] = UploadFile(req['upload'])
        try:
            value = fn(**kwargs)
            if inspect.isawaitable(value):
                value = await value
            return json.dumps(dict(value=value), ensure_ascii=False, allow_nan=False)
        except HTTPException as e:
            return json.dumps(dict(error=str(e)), ensure_ascii=False)
    return json.dumps(dict(error='此接口仅在授权环境中可用'), ensure_ascii=False)
