import type { LandingDict } from "./types";
export function createEnDict(_allowSignup: boolean): LandingDict {
  return {
    header: {
      cta: "Open Chimii",
      dashboard: "Open Chimii",
      navigation: "Primary navigation",
      openMenu: "Open navigation menu",
      closeMenu: "Close navigation menu",
    },

    footer: {
      tagline: "AI learning and creation for children",
      cta: "Open Chimii",
      copyright: "© {year} Chimii",
      groups: {
        product: {
          label: "Chimii",
          links: [
            {
              label: "About Chimii",
              href: "/about",
            },
            {
              label: "Download",
              href: "/download",
            },
          ],
        },
      },
    },
    about: {
      title: "About Chimii",
      paragraphs: [
        "Chimii is a place for children and families to learn and create together. We turn everyday practice into something kids want to try.",
        "There’s a playful way to remember tricky Chinese characters.",
        "“I know that character. How do I write it again?” At Chimii, children build characters from pieces like a puzzle. Families can log words missed in dictation, revisit them over time and print worksheets to practice writing from memory.",
        "Kids can also bring their ideas to life with bricks and explore how circuits work, one experiment at a time.",
        "Parents can plan practice, check progress and join in the fun.",
      ],
      cta: "Open Chimii",
    },
    download: {
      hero: {
        macArm64: {
          title: "Chimii for macOS",
          sub: "Apple Silicon",
          primary: "Download (.dmg)",
          altZip: "or download .zip",
        },
        macIntel: {
          title: "Chimii for macOS",
          sub: "Intel",
          primary: "Download (.dmg)",
          altZip: "or download .zip",
        },
        winX64: {
          title: "Chimii for Windows",
          sub: "Windows x64",
          primary: "Download (.exe)",
        },
        winArm64: {
          title: "Chimii for Windows",
          sub: "Windows ARM64",
          primary: "Download (.exe)",
        },
        linux: {
          title: "Chimii for Linux",
          sub: "Linux",
          primary: "Download AppImage",
          altFormats: "or .deb / .rpm",
        },
        unknown: {
          title: "Pick your platform",
          sub: "All supported installers are listed below.",
        },
        safariMacHint: "On an Intel Mac? Pick the Intel build below.",
        archFallbackHint: "Wrong arch? All formats are listed below.",
      },
      allPlatforms: {
        title: "All platforms",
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
        unavailable: "Not available",
        unsignedMacWarning:
          "The macOS installers are not signed with an Apple Developer ID or notarized. macOS may block the first launch; download only from this site or the official GitHub Release.",
      },
      footer: {
        releaseNotes: "v{version} release notes",
        allReleases: "View all releases",
        currentVersion: "Current version: {version}",
        versionUnavailable: "Version fetch failed — check GitHub instead",
        sourceUnavailable: "Release service unavailable — check GitHub instead",
        noRelease: "Installers have not been published yet",
        incompleteRelease: "Some platform installers are still being published",
      },
    },
  };
}
