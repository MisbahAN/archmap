package com.shop.domain;

import jakarta.persistence.*;
import java.util.List;

@Entity
public class Owner {
    @Id
    private Long id;

    @OneToMany(mappedBy = "owner")
    private List<Item> items;
}
