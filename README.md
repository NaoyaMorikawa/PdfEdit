# PdfEdit

PdfEditは、Windows上でPDFの整理・編集・変換・保護を行うデスクトップアプリです。処理はすべて端末内で完結し、PDFや認識結果を外部サーバーへ送信しません。Electronのセッション層でもHTTP/HTTPS通信を遮断しています。

## 機能

| カテゴリ | 機能 | 説明 |
|---|---|---|
| 整理 | 結合・分割 | 複数PDFの結合、1ページ単位・固定ページ数・範囲指定での分割 |
| 整理 | 削除・抽出・回転 | ページ範囲を指定した削除、抽出、90度単位の回転 |
| 整理 | ページ整理 | サムネイルによる並べ替え、回転、削除、空白ページ挿入 |
| 最適化 | 圧縮・修復 | PDF構造・画像・フォントの最適化、壊れた構造の再構築 |
| 最適化 | OCR | 日本語・英語を認識し、元の単語位置へ不可視テキストを追加 |
| 変換 | 画像 / PDF | JPG・PNGからPDFを作成、PDFページをJPG・PNGへ出力 |
| 変換 | Office / PDF | Word・PowerPoint・ExcelをPDFへ変換 |
| 変換 | PDF / Office | PDFをWord・PowerPoint・Excelへ変換 |
| 変換 | HTML / PDF | ローカルHTMLをPDFへ変換 |
| 編集 | PDF編集 | テキスト、画像、四角形、直線、フリーハンド線を追加 |
| 編集 | 透かし・番号・署名 | 日本語透かし、ページ番号、手書き・文字署名を追加 |
| 編集 | トリミング | プレビューで選択した範囲にページを切り抜き |
| セキュリティ | 墨消し | ページごとの複数矩形またはキーワードで内容を完全削除 |
| セキュリティ | 保護・解除 | AES-256パスワード保護と権限設定、保護の解除 |
| セキュリティ | PDF比較 | 2つのPDFを左右に表示し、異なるテキスト行を強調 |

## インストール

1. GitHub Releasesから `PdfEdit-Setup-x.y.z.exe` をダウンロードします。
2. ダウンロードしたセットアップを実行します。
3. Windows SmartScreenが表示された場合は、発行元と入手元を確認したうえで「詳細情報」→「実行」を選択します。
4. 画面に従ってインストール先を選択します。

## 使い方

1. 左サイドバーからツールを選びます。
2. ファイルをドロップするか「ファイルを選択」を押します。
3. 必要に応じてページやオプションを設定します。
4. 「処理を実行」を押し、結果を確認して保存します。

ショートカットは `Ctrl+O`（ファイルを開く）、`Ctrl+S`（結果を保存）、`Esc`（ホームへ戻る）です。処理中の `Esc` は無効です。

## 動作要件

- Windows 10 / 11 x64
- Office文書からPDFへの変換には、Microsoft OfficeまたはLibreOfficeが必要
- OCRや通常のPDF処理にインターネット接続は不要

## 開発者向け

Node.js 22 LTS以降とnpmを推奨します。

```powershell
npm install
npm start
npm run dist
```

主なファイル構成:

- `main.js`: Electronメインプロセス、ファイルI/O、MuPDF、Office変換
- `preload.js`: 安全なrenderer APIの公開
- `app/index.html`: アプリ画面の構造
- `app/style.css`: UIデザイン
- `app/app.js`: UI状態、プレビュー、ツール実行制御、OCR
- `app/tools.js`: pdf-libを使うPDF編集処理
- `build/icon.ico`: Windowsアプリアイコン

## 制限事項

- PDFからWord / Excelへの変換は抽出テキストを基にするため、元のレイアウトを完全には再現しません。
- PDFからPowerPointへの変換は各ページを画像として配置します。
- 「強（画像化）」圧縮ではテキストが画像になり、検索・コピーできません。
- Office変換の品質は、端末にインストールされたMicrosoft OfficeまたはLibreOfficeに依存します。
- 保護パスワードには、MuPDFの保存オプションとの衝突を避けるため `,` と `=` を使用できません。
- 電子署名証明書を用いたデジタル署名には対応していません。

## プライバシー

PDF、画像、OCRデータは端末内だけで処理されます。OCR言語データは依存パッケージに同梱され、初回利用時にアプリのユーザーデータ領域へコピーされます。`main.js` の `webRequest.onBeforeRequest` でHTTP/HTTPS要求をキャンセルし、ウィンドウ遷移と新規ウィンドウも拒否しています。

## ライセンス

本プロジェクトは **AGPL-3.0-or-later** で提供されます。詳細は [LICENSE](LICENSE) を参照してください。

主要依存ライブラリ:

| ライブラリ | ライセンス |
|---|---|
| Electron | MIT |
| pdf-lib / @pdf-lib/fontkit | MIT |
| MuPDF | AGPL-3.0-or-later |
| Tesseract.js / Tesseract OCR | Apache-2.0 |
| docx | MIT |
| ExcelJS | MIT |
| PptxGenJS | MIT |
| Noto Sans JP | SIL Open Font License 1.1 |

配布時は各依存ライブラリのライセンス条件も確認してください。
