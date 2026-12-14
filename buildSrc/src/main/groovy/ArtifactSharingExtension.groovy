import org.gradle.api.artifacts.Configuration
import org.gradle.api.artifacts.ConfigurationContainer
import org.gradle.api.artifacts.DependencyScopeConfiguration
import org.gradle.api.artifacts.ResolvableConfiguration
import org.gradle.api.artifacts.dsl.DependencyHandler
import org.gradle.api.file.Directory
import org.gradle.api.file.FileCollection
import org.gradle.api.file.ProjectLayout
import org.gradle.api.file.RegularFile
import org.gradle.api.invocation.Gradle
import org.gradle.api.logging.Logger
import org.gradle.api.logging.Logging
import org.gradle.api.model.ObjectFactory
import org.gradle.api.provider.Provider
import org.gradle.api.tasks.TaskContainer

import javax.inject.Inject

/**
 * Extension for sharing artifacts between projects.
 * as gradle 8++ really complicates the sharing of artifacts between projects,
 * this extension provides a simple way to publish and consume artifacts.
 * At both the producer and consumer you can use the extension via:
 *  apply plugin: 'artifact-sharing'
 *
 * On the producer side just use:
 *   tasks.register("myTask",MyTaskType){
 *      sharedArtifacts.publishArtifact("myArtifact", it.outputDir,it)
 *      ....
 * On the consumer side you can use:
 *  tasks.register("myConsumerTask",MyConsumerTaskType){
 *     input.files(sharedArtifacts.from(":myProducerProject","myArtifact"))
 *  }
 *
 *  with fromSingleFile you can also get a single file from the producer (will fail if there is not exactly one file)
 *  with intoLegacyTask you can also inject the artifact into a legacy task that expects a property to be set with the file (e.g. a Copy task)
 */

abstract class ArtifactSharingExtension {
    private static final Logger logger = Logging.getLogger(ArtifactSharingExtension)
    private final ConfigurationContainer configurations
    private final DependencyHandler dependencies
    private final ProjectLayout layout
    private final ObjectFactory objects
    private final TaskContainer tasks
    private final String projectName
    private final Gradle gradle

    @Inject
    ArtifactSharingExtension(
            String projectName,
            ConfigurationContainer configurations,
            DependencyHandler dependencies,
            ProjectLayout layout,
            ObjectFactory objects,
            TaskContainer tasks,
            Gradle gradle

    ) {
        this.configurations = configurations
        this.dependencies = dependencies
        this.layout = layout
        this.objects = objects
        this.tasks = tasks
        this.projectName = projectName
        this.gradle = gradle
    }

    // --- PRODUCER ---
    /**
     * Publishes an artifact for sharing with other projects.
     * It is important that the artifactProvider is a task-mapped provider (e.g. myTask.flatMap { it.outputDir }) or that the builtByTasks are provided,
     * otherwise the artifact may not be produced before it is consumed.
     * Therefore a check is run that will fail the build if no producer task is found for the published artifact.
     * @param name The name of the artifact (used as the configuration name).
     * @param artifactProvider A provider for the artifact to be published.
     * @param builtByTasks Optional tasks that produce the artifact.
     */
    void publishArtifact(String name, Provider<?> artifactProvider,Object... builtByTasks) {
        logger.info("Publishing artifact ${name} for project ${projectName}")
        if (artifactProvider == null) {
            throw new IllegalArgumentException("[${projectName}] Cannot publish '${name}': artifactProvider is null")
        }
        String configName = "${name}"
        def storedName=projectName
        if (configurations.findByName(configName) == null) {
            def configProvider = configurations.consumable(configName) {
                outgoing.artifact(artifactProvider) { artifact ->
                    if (builtByTasks != null && builtByTasks.length > 0) {
                        logger.info("Adding builtBy tasks for ${name}: ${builtByTasks}")
                        artifact.builtBy(builtByTasks)
                    }
                }
            }
            gradle.taskGraph.whenReady {
                //check that we have a producer task for the artifact, otherwise the consumer may fail to resolve it
                def outgoingArtifacts = configProvider.get().outgoing.artifacts
                def producers = outgoingArtifacts.buildDependencies.getDependencies(null)
                if (producers.isEmpty()) {
                    throw new IllegalStateException(
                        "[${storedName}] Published artifact '${name}' has NO producer task! " +
                        "Pass a task-mapped Provider (e.g. myTask.flatMap { it.outputDir }) or pass the task via builtByTasks."
                    )
                }
                logger.info("[{}] Verified producer tasks for '{}': {}", storedName, name, producers*.path)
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
    /**
     * Returns a FileCollection for the published artifact from the given project.
     * @param projectPath The path of the producer project (e.g. ":myProducerProject").
     * @param name The name of the published artifact.
     * @param includePattern Optional include pattern to filter the files.
     * @return A FileCollection containing the files of the published artifact.
     */
    FileCollection from(String projectPath,String name, String includePattern = null) {
        FileCollection collection = objects.fileCollection().from(resolveConfig(projectPath, name))
        return includePattern ? collection.asFileTree.matching { include includePattern } : collection
    }

    /**
     * Returns a Provider for a single file from the published artifact of the given project.
     * It will throw an exception if there is not exactly one file in the artifact.
     * @param projectPath The path of the producer project (e.g. ":myProducerProject").
     * @param name The name of the published artifact.
     * @param includePattern Optional include pattern to filter the files.
     * @return A Provider containing the single file of the published artifact.
     */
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

    /**
     * Injects the published artifact from the given project into a legacy task that expects a property to be set with the file.
     * @param taskName The name of the legacy task.
     * @param propertyName The name of the property in the legacy task that should be set with the artifact file.
     * @param projectPath The path of the producer project (e.g. ":myProducerProject").
     * @param name The name of the published artifact.
     * @param includePattern Optional include pattern to filter the files.
     */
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
