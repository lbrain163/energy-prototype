package local.energy;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

@SpringBootApplication
@Controller
public class EnergyApplication implements WebMvcConfigurer {
    public static void main(String[] args) {
        SpringApplication.run(EnergyApplication.class, args);
    }

    @Bean
    public HikariDataSource dataSource(@Value("${energy.db}") String file) throws IOException {
        Path path = Paths.get(file).toAbsolutePath().normalize();
        Files.createDirectories(path.getParent());
        HikariDataSource pool = new HikariDataSource();
        pool.setJdbcUrl("jdbc:sqlite:" + path);
        pool.setConnectionInitSql("PRAGMA foreign_keys=ON");
        pool.addDataSourceProperty("busy_timeout","8000");
        // Serialize local transactions on one SQLite connection, including change logging.
        pool.setMaximumPoolSize(1);
        return pool;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        mount(registry, "/html/**", "frontend-html");
        mount(registry, "/vue/**", "frontend-vue/dist");
        mount(registry, "/shared/**", "shared");
    }

    private static void mount(ResourceHandlerRegistry registry, String pattern, String directory) {
        String absolute = Paths.get(directory).toAbsolutePath().normalize() + File.separator;
        registry.addResourceHandler(pattern).addResourceLocations(new FileSystemResource(absolute));
    }

    @GetMapping(value = {"/", "/index.html"}, produces = MediaType.TEXT_HTML_VALUE)
    @ResponseBody
    public Resource home() {
        return index("index.html");
    }

    @GetMapping(value = "/html/", produces = MediaType.TEXT_HTML_VALUE)
    @ResponseBody
    public Resource html() {
        return index("frontend-html/index.html");
    }

    @GetMapping(value = "/vue/", produces = MediaType.TEXT_HTML_VALUE)
    @ResponseBody
    public Resource vue() {
        return index("frontend-vue/dist/index.html");
    }

    @GetMapping("/html")
    public String redirectHtml() {
        return "redirect:/html/";
    }

    @GetMapping("/vue")
    public String redirectVue() {
        return "redirect:/vue/";
    }

    private Resource index(String file) {
        Resource resource = new FileSystemResource(file);
        if (!resource.isReadable()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return resource;
    }
}
