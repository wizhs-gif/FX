from pathlib import Path

def replace(path, changes):
    source = path.read_text(encoding='utf8')
    for old,new in changes:
        if source.count(old) != 1:
            raise ValueError(f'Expected unique replacement: {path}: {old[:60]}')
        source=source.replace(old,new)
    path.write_text(source,encoding='utf8')

replace(Path('D:/FX/src/App.tsx'),[
    ("import { UiShell } from './components/UiShell';", "import { UiShell } from './components/UiShell';\nimport { AssetEffect } from './components/AssetEffect';\nimport { UiIcon } from './components/UiIcon';"),
    ('<SettlementCard snapshot={', '<SettlementCard reducedMotion={reducedMotion} borrowedCents={snapshot.borrowedCents} snapshot={'),
    ('<small className="eyebrow">THE LAST TRADE</small>', '<div className="end-art" aria-hidden="true"><AssetEffect asset="settlement.effect.failure" reducedMotion={reducedMotion} /></div>\n      <small className="eyebrow">THE LAST TRADE</small>'),
    ('正式美术和音效尚待替换。当前显示粉色占位效果。', '像素 UI 与结算特效已接入，事件插画仍为示意图，音效尚待接入。'),
    ('>开始新局</button>', '><UiIcon name="reset" />开始新局</button>'),
    ('>关闭并继续 ×</button>', '>关闭并继续 <UiIcon name="close" /></button>'),
    ('aria-label="关闭提示">×</button>', 'aria-label="关闭提示"><UiIcon name="close" /></button>'),
])
replace(Path('D:/FX/src/components/SessionDialogs.tsx'),[
    ("import { useModalFocus } from '../hooks/useModalFocus';", "import { useModalFocus } from '../hooks/useModalFocus';\nimport { UiIcon } from './UiIcon';"),
    ('>继续游戏</button>', '><UiIcon name="play" />继续游戏</button>'),
    ('>开始新局</button>', '><UiIcon name="reset" />开始新局</button>'),
])
