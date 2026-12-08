package com.flowdesk.architecture;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Source-level anti-cheat guard running inside `mvn test`.
 * Complements ArchUnit bytecode rules and guards/anti-cheat-guard.mjs by verifying
 * no Chinese natural-language regexes or keyword-routing hacks sneak into Java
 * domain or application source files.
 */
class AntiChineseRegexSourceTest {

    private static final Pattern BLOCK_COMMENT = Pattern.compile("/\\*[\\s\\S]*?\\*/");
    private static final Pattern LINE_COMMENT = Pattern.compile("//[^\\r\\n]*");

    // Matches regex/routing calls with a double-quoted argument containing CJK Unified Ideographs
    private static final Pattern FORBIDDEN_CJK_CALL = Pattern.compile(
            "(?:Pattern\\.(?:compile|matches)|\\.(?:matches|replaceAll|replaceFirst|contains|startsWith|endsWith|indexOf))\\s*\\([^\\r\\n]*\"[^\"\\r\\n]*[\\u3400-\\u4DBF\\u4E00-\\u9FFF][^\"\\r\\n]*\"");

    @Test
    void domainAndApplicationSourcesMustNotContainChineseRegexOrKeywordRouting() throws IOException {
        Path sourceRoot = Path.of("src", "main", "java", "com", "flowdesk");
        assertTrue(Files.isDirectory(sourceRoot), "Expected Java source directory: " + sourceRoot.toAbsolutePath());

        List<String> violations = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(sourceRoot)) {
            List<Path> strictFiles = walk
                    .filter(Files::isRegularFile)
                    .filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> {
                        String normalized = p.toString().replace('\\', '/');
                        return normalized.contains("/domain/") || normalized.contains("/application/");
                    })
                    .toList();

            assertTrue(!strictFiles.isEmpty(), "Expected at least one domain/application Java file to scan");

            for (Path file : strictFiles) {
                String content = Files.readString(file, StandardCharsets.UTF_8);
                String withoutBlock = BLOCK_COMMENT.matcher(content).replaceAll("");
                String stripped = LINE_COMMENT.matcher(withoutBlock).replaceAll("");

                Matcher matcher = FORBIDDEN_CJK_CALL.matcher(stripped);
                while (matcher.find()) {
                    violations.add(file + " -> " + matcher.group().trim());
                }
            }
        }

        assertTrue(
                violations.isEmpty(),
                "Forbidden Chinese regex or keyword-routing hack detected in domain/application:\n  "
                        + String.join("\n  ", violations));
    }
}
