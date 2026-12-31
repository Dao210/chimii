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
        "Chimii は、子どもと家族が一緒に学び、作るための場所です。単調になりがちな毎日の練習に、子どもが自分から挑戦したくなる遊びを取り入れました。",
        "何度も書き間違える漢字を、パズルで楽しく覚えよう。",
        "「読めるけど、どう書くんだっけ？」そんなときは、漢字をパーツに分けて自分で組み立ててみましょう。間違えた字を記録し、間隔をあけて復習したり、紙に書いたりして、苦手な字を重点的に練習できます。",
        "ブロックで思い描いた作品を作ったり、回路の仕組みを確かめたりしながら、ものづくりの楽しさにも出会えます。",
        "保護者の方は練習内容を選び、学習記録を振り返りながら、お子さんと一緒に創作を楽しめます。",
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
