import type { LandingDict } from "./types";
export function createJaDict(_allowSignup: boolean): LandingDict {
  return {
    header: {
      cta: "Chimii を開く",
      dashboard: "Chimii を開く",
      navigation: "メインナビゲーション",
      openMenu: "メニューを開く",
      closeMenu: "メニューを閉じる",
    },

    footer: {
      tagline: "子どものための AI 学習と創作",
      cta: "Chimii を開く",
      copyright: "© {year} Chimii",
      groups: {
        product: {
          label: "Chimii",
          links: [
            {
              label: "Chimii について",
              href: "/about",
            },
            {
              label: "ダウンロード",
              href: "/download",
            },
          ],
        },
      },
    },
    about: {
      title: "Chimii について",
      paragraphs: [
        "漢字の仕組みを調べ、ブロックを組み立て、回路を試してみましょう。AI が子どもの発想を形にするお手伝いをします。",
        "保護者はアプリを選び、子どもモードを管理し、練習や作品を一緒に振り返ることができます。",
      ],
      cta: "Chimii を開く",
    },
    download: {
      hero: {
        macArm64: {
          title: "Chimii for macOS",
          sub: "Apple Silicon",
          primary: "ダウンロード (.dmg)",
          altZip: "または .zip",
        },
        macIntel: {
          title: "Chimii for macOS",
          sub: "Intel",
          primary: "ダウンロード (.dmg)",
          altZip: "または .zip",
        },
        winX64: {
          title: "Chimii for Windows",
          sub: "Windows x64",
          primary: "ダウンロード (.exe)",
        },
        winArm64: {
          title: "Chimii for Windows",
          sub: "Windows ARM64",
          primary: "ダウンロード (.exe)",
        },
        linux: {
          title: "Chimii for Linux",
          sub: "Linux",
          primary: "AppImage をダウンロード",
          altFormats: "または .deb / .rpm",
        },
        unknown: {
          title: "プラットフォームを選択",
          sub: "対応する全インストーラーは以下の通りです。",
        },
        safariMacHint: "Intel Mac の場合?下の Intel 版をお選びください。",
        archFallbackHint:
          "アーキテクチャが違う?全フォーマットは以下の通りです。",
      },
      allPlatforms: {
        title: "全プラットフォーム",
        macArm64Label: "macOS · Apple Silicon",
        macX64Label: "macOS · Intel",
        winX64Label: "Windows · x64",
        winArm64Label: "Windows · ARM64",
        linuxX64Label: "Linux · x64",
        linuxArm64Label: "Linux · ARM64",
        formatDmg: ".dmg",
        formatZip: ".zip",
        formatExe: ".exe",
        formatAppImage: ".AppImage",
        formatDeb: ".deb",
        formatRpm: ".rpm",
        unavailable: "利用不可",
        unsignedMacWarning:
          "macOS インストーラーは Apple Developer ID で署名または公証されていません。初回起動時に macOS にブロックされる場合があります。公式サイトまたは公式 GitHub Release からのみダウンロードしてください。",
      },
      footer: {
        releaseNotes: "v{version} リリースノート",
        allReleases: "全リリースを見る",
        currentVersion: "現在のバージョン:{version}",
        versionUnavailable: "バージョン取得失敗 — GitHub で確認してください",
        sourceUnavailable:
          "リリースサービスを利用できません — GitHub で確認してください",
        noRelease: "インストーラーはまだ公開されていません",
        incompleteRelease: "一部プラットフォーム向けインストーラーを公開中です",
      },
    },
  };
}
