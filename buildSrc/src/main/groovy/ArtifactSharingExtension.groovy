import org.gradle.api.artifacts.Configuration
import org.gradle.api.artifacts.ConfigurationContainer
import org.gradle.api.artifacts.DependencyScopeConfiguration
import org.gradle.api.artifacts.ResolvableConfiguration
import org.gradle.api.artifacts.dsl.DependencyHandler
import org.gradle.api.file.Directory
import org.gradle.api.file.FileCollection
import org.gradle.api.file.ProjectLayout
import org.gradle.api.file.RegularFile
import org.gradle.api.logging.Logger
import org.gradle.api.logging.Logging
import org.gradle.api.model.ObjectFactory
import org.gradle.api.provider.Provider
import org.gradle.api.tasks.TaskContainer

import javax.inject.Inject

abstract class ArtifactSharingExtension {
    private static final Logger logger = Logging.getLogger(ArtifactSharingExtension)
    private final ConfigurationContainer configurations
    private final DependencyHandler dependencies
    private final ProjectLayout layout
    private final ObjectFactory objects
    private final TaskContainer tasks
    private final String projectName

    @Inject
    ArtifactSharingExtension(
            String projectName,
            ConfigurationContainer configurations,
            DependencyHandler dependencies,
            ProjectLayout layout,
            ObjectFactory objects,
            TaskContainer tasks

    ) {
        this.configurations = configurations
        this.dependencies = dependencies
        this.layout = layout
        this.objects = objects
        this.tasks = tasks
        this.projectName = projectName
    }

    // --- PRODUCER ---
    void publishArtifact(String name, Provider<?> artifactProvider,Object... builtByTasks) {
        logger.info("Publishing artifact ${name} for project ${projectName}")
        if (artifactProvider == null) {
            throw new IllegalArgumentException("[${projectName}] Cannot publish '${name}': artifactProvider is null")
        }
        String configName = "${name}"
        if (configurations.findByName(configName) == null) {
            configurations.consumable(configName) {
                outgoing.artifact(artifactProvider) { artifact ->
                    if (builtByTasks != null && builtByTasks.length > 0) {
                        logger.info("Adding builtBy tasks for ${name}: ${builtByTasks}")
                        artifact.builtBy(builtByTasks)
                    }
                }
            }
        }
    }

    // --- INTERNAL RESOLVER ---
    private Provider<ResolvableConfiguration> resolveConfig(String projectPath, String name) {
        String safePath = projectPath.replace(':', '_')
        String scopeName = "Scope_${safePath}_${name}"
        String resolvableName = "Files_${safePath}_${name}"

        if (configurations.findByName(scopeName) == null) {
            Provider<DependencyScopeConfiguration> scope = configurations.dependencyScope(scopeName)
            dependencies.add(scope.name, dependencies.project(path: projectPath, configuration: "${name}"))
        }

        if (configurations.findByName(resolvableName) == null) {
            Configuration scopeConfig = configurations.getByName(scopeName)
            return configurations.resolvable(resolvableName) {
                extendsFrom(scopeConfig)
            }
        }

        return configurations.named(resolvableName, ResolvableConfiguration)
    }

    // --- CONSUMERS ---
    FileCollection from(String projectPath,String name, String includePattern = null) {
        FileCollection collection = objects.fileCollection().from(resolveConfig(projectPath, name))
        return includePattern ? collection.asFileTree.matching { include includePattern } : collection
    }

    Provider<RegularFile> singleFileFrom(String projectPath, String name, String includePattern = null) {
        FileCollection targetFiles = from(projectPath, name, includePattern)
        Directory projectDir = layout.projectDirectory
        return targetFiles.elements.map { locations ->
            if (locations.size() != 1) {
                throw new IllegalStateException("Expected exactly 1 file for '${name}' from '${projectPath}', but found ${locations.size()}: ${locations*.asFile}")
            }
            return projectDir.file(locations.iterator().next().asFile.absolutePath)
        }
    }

    void intoLegacyTask(String taskName, String propertyName, String projectPath, String name, String includePattern = null) {
        FileCollection targetFiles = from(projectPath, name, includePattern)
        tasks.named(taskName) { task ->
            task.inputs.files(targetFiles)
            task.doFirst {
                task."${propertyName}" = targetFiles.singleFile
            }
        }
    }
}
