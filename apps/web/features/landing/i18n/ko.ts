import type { LandingDict } from "./types";
export function createKoDict(_allowSignup: boolean): LandingDict {
  return {
    header: {
      cta: "Chimii 열기",
      dashboard: "Chimii 열기",
      navigation: "주요 메뉴",
      openMenu: "메뉴 열기",
      closeMenu: "메뉴 닫기",
    },

    footer: {
      tagline: "어린이를 위한 AI 학습과 창작",
      cta: "Chimii 열기",
      copyright: "© {year} Chimii",
      groups: {
        product: {
          label: "Chimii",
          links: [
            {
              label: "Chimii 소개",
              href: "/about",
            },
            {
              label: "다운로드",
              href: "/download",
            },
          ],
        },
      },
    },
    about: {
      title: "Chimii 소개",
      paragraphs: [
        "한자의 구조를 살펴보고 블록을 조립하며 회로를 실험해 보세요. AI가 아이의 생각을 작품으로 만드는 과정을 돕습니다.",
        "보호자는 앱을 선택하고 어린이 모드를 관리하며 연습 기록과 작품을 함께 돌아볼 수 있습니다.",
      ],
      cta: "Chimii 열기",
    },
    download: {
      hero: {
        macArm64: {
          title: "Chimii for macOS",
          sub: "Apple Silicon",
          primary: "다운로드(.dmg)",
          altZip: "또는 .zip",
        },
        macIntel: {
          title: "Chimii for macOS",
          sub: "Intel",
          primary: "다운로드(.dmg)",
          altZip: "또는 .zip",
        },
        winX64: {
          title: "Chimii for Windows",
          sub: "Windows x64",
          primary: "다운로드(.exe)",
        },
        winArm64: {
          title: "Chimii for Windows",
          sub: "Windows ARM64",
          primary: "다운로드(.exe)",
        },
        linux: {
          title: "Chimii for Linux",
          sub: "Linux",
          primary: "AppImage 다운로드",
          altFormats: "또는 .deb / .rpm",
        },
        unknown: {
          title: "플랫폼 선택",
          sub: "지원되는 모든 설치 파일은 아래에 있습니다.",
        },
        safariMacHint: "Intel Mac인가요? 아래에서 Intel 버전을 선택하세요.",
        archFallbackHint: "아키텍처가 다른가요? 모든 포맷은 아래에 있습니다.",
      },
      allPlatforms: {
        title: "모든 플랫폼",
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
        unavailable: "사용 불가",
        unsignedMacWarning:
          "macOS 설치 파일은 Apple Developer ID로 서명되거나 공증되지 않았습니다. 처음 실행할 때 macOS에서 차단될 수 있으므로 공식 사이트 또는 공식 GitHub Release에서만 다운로드하세요.",
      },
      footer: {
        releaseNotes: "v{version} 릴리스 노트",
        allReleases: "모든 릴리스 보기",
        currentVersion: "현재 버전:{version}",
        versionUnavailable: "버전 가져오기 실패 — GitHub에서 확인하세요",
        sourceUnavailable:
          "릴리스 서비스를 사용할 수 없습니다 — GitHub에서 확인하세요",
        noRelease: "설치 프로그램이 아직 게시되지 않았습니다",
        incompleteRelease: "일부 플랫폼 설치 프로그램을 게시하는 중입니다",
      },
    },
  };
}
