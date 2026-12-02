import org.gradle.api.Project
import org.gradle.api.artifacts.Configuration
import org.gradle.api.artifacts.DependencyScopeConfiguration
import org.gradle.api.artifacts.ResolvableConfiguration
import org.gradle.api.file.FileCollection
import org.gradle.api.file.RegularFile
import org.gradle.api.provider.Provider
import javax.inject.Inject

abstract class ArtifactSharingExtension {
    private final Project project

    @Inject
    ArtifactSharingExtension(Project project) {
        this.project = project
    }

    // --- PRODUCER ---
    void publishArtifact(String prefix, String name, Provider<?> artifactProvider) {
        String configName = "${prefix}_${name}"
        if (project.configurations.findByName(configName) == null) {
            project.configurations.consumable(configName) {
                outgoing.artifact(artifactProvider)
            }
        }
    }

    // --- INTERNAL RESOLVER ---
    private Provider<ResolvableConfiguration> resolveConfig(String projectPath, String prefix, String name) {
        String safePath = projectPath.replace(':', '_')
        String scopeName = "${prefix}Scope_${safePath}_${name}"
        String resolvableName = "${prefix}Files_${safePath}_${name}"

        if (project.configurations.findByName(scopeName) == null) {
            Provider<DependencyScopeConfiguration> scope = project.configurations.dependencyScope(scopeName)
            project.dependencies.add(scope.name, project.dependencies.project(path: projectPath, configuration: "${prefix}_${name}"))
        }

        if (project.configurations.findByName(resolvableName) == null) {
            Configuration scopeConfig = project.configurations.getByName(scopeName)
            return project.configurations.resolvable(resolvableName) {
                extendsFrom(scopeConfig)
            }
        }

        return project.configurations.named(resolvableName, ResolvableConfiguration)
    }

    // --- CONSUMERS ---
    FileCollection from(String projectPath, String prefix, String name, String includePattern = null) {
        def elementsProvider = resolveConfig(projectPath, prefix, name).flatMap { it.elements }
        FileCollection collection = project.files(elementsProvider)
        return includePattern ? collection.asFileTree.matching { include includePattern } : collection
    }

    Provider<RegularFile> singleFileFrom(String projectPath, String prefix, String name, String includePattern = null) {
        FileCollection targetFiles = from(projectPath, prefix, name, includePattern)
        def projectDir = project.layout.projectDirectory
        return resolveConfig(projectPath, prefix, name).flatMap { resolvable ->
            resolvable.elements.map {
                return projectDir.file(targetFiles.singleFile.absolutePath)
            }
        }
    }

    void intoLegacyTask(String taskName, String propertyName, String projectPath, String prefix, String name, String includePattern = null) {
        FileCollection targetFiles = from(projectPath, prefix, name, includePattern)
        project.tasks.named(taskName) { task ->
            task.inputs.files(targetFiles)
            task.doFirst {
                task."${propertyName}" = targetFiles.singleFile
            }
        }
    }
}
