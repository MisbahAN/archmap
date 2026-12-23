package com.shop.web;

import com.shop.domain.Item;
import com.shop.service.*;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/items")
public class ItemController {
    @GetMapping
    public String list() { return ""; }

    @GetMapping("/{id}")
    public Item one(@PathVariable Long id) { return null; }

    @PostMapping
    public Item create(@Valid @RequestBody Item item) { return item; }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping(value = "/{id}")
    public void remove(@PathVariable Long id) {}

    @RequestMapping(path = "/legacy", method = RequestMethod.PUT)
    public void legacy() {}
}
