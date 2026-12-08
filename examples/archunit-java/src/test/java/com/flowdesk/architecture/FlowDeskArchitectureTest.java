package com.flowdesk.architecture;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.lang.conditions.ArchConditions.callMethod;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

/**
 * FlowDesk Hexagonal DDD Architectural Fitness Tests (Java 21 LTS + ArchUnit 1.5.1).
 *
 * Enforces strict inward-only dependencies and blocks AI regex/framework shortcuts
 * in domain and application code at Maven test time.
 */
@AnalyzeClasses(packages = "com.flowdesk", importOptions = ImportOption.DoNotIncludeTests.class)
public class FlowDeskArchitectureTest {

    @ArchTest
    static final ArchRule domain_must_be_pure_and_independent =
            noClasses()
                    .that().resideInAPackage("..domain..")
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "..application..",
                            "..infrastructure..",
                            "org.springframework..",
                            "jakarta.persistence..",
                            "javax.persistence..",
                            "java.sql..",
                            "javax.sql..")
                    .because("Domain layer must stay framework-free, SQL-free, and independent of outer layers");

    @ArchTest
    static final ArchRule application_must_not_depend_on_infrastructure_or_frameworks =
            noClasses()
                    .that().resideInAPackage("..application..")
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "..infrastructure..",
                            "org.springframework..",
                            "jakarta.persistence..",
                            "javax.persistence..",
                            "java.sql..",
                            "javax.sql..")
                    .because("Application layer must orchestrate through ports and never depend on adapters, Spring, or SQL");

    @ArchTest
    static final ArchRule domain_and_application_must_not_use_regex_apis =
            noClasses()
                    .that().resideInAnyPackage("..domain..", "..application..")
                    .should().dependOnClassesThat().resideInAPackage("java.util.regex..")
                    .because("Domain and application layers must use strong types/enums instead of natural-language regexes");

    @ArchTest
    static final ArchRule domain_and_application_must_not_call_string_regex_methods =
            noClasses()
                    .that().resideInAnyPackage("..domain..", "..application..")
                    .should(
                            callMethod(String.class, "matches", String.class)
                                    .or(callMethod(String.class, "replaceAll", String.class, String.class))
                                    .or(callMethod(String.class, "replaceFirst", String.class, String.class)))
                    .because("Prevent bypassing java.util.regex ban via String.matches/replaceAll/replaceFirst");

    @ArchTest
    static final ArchRule bounded_contexts_must_be_free_of_cycles =
            slices()
                    .matching("com.flowdesk.(*)..")
                    .should().beFreeOfCycles()
                    .because("Bounded contexts must not form cyclic dependencies");

    @ArchTest
    static final ArchRule ticket_layers_must_be_free_of_cycles =
            slices()
                    .matching("com.flowdesk.ticket.(*)..")
                    .should().beFreeOfCycles()
                    .because("Hexagonal layers (domain/application/infrastructure) must form a strict acyclic DAG");
}
