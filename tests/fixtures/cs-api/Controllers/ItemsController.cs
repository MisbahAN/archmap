using System;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Models;

namespace Shop.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ItemsController : ControllerBase
{
    [HttpGet("{id}")]
    public Item One(int id) => null;

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public IActionResult Create([FromBody] Item item)
    {
        if (!ModelState.IsValid) return BadRequest();
        return Ok();
    }

    [AllowAnonymous]
    [HttpDelete("{id:int}")]
    public IActionResult Remove(int id) => Ok();
}
