/*
* Greedy Navigation
*
* http://codepen.io/lukejacksonn/pen/PwmwWV
*
*/

var $nav = $('#site-nav');
var $btn = $('#site-nav button');
var $vlinks = $('#site-nav .visible-links');
var $vlinks_persist_tail = $vlinks.children("*.persist.tail");
var $hlinks = $('#site-nav .hidden-links');

function updateNav() {
  var width = $nav.width();
  if ($hlinks.children().length || $vlinks.width() > width) {
    // Include the button padding and leave a gap beside the theme toggle.
    $btn.removeClass('hidden');
    var menuWidth = width - $btn.outerWidth() - 10;

    // Link widths change at responsive breakpoints. Try each link at its
    // current size, reclaiming the button's space if the entire row fits.
    while ($hlinks.children().length && $vlinks.width() < width) {
      $hlinks.children().first().insertBefore($vlinks_persist_tail);
      if ($vlinks.width() > menuWidth) break;
    }
    if ($hlinks.children().length || $vlinks.width() > width) {
      while ($vlinks.width() > menuWidth) {
        var last = $vlinks.children(':not(.persist)').last();
        if (!last.length) break;
        last.prependTo($hlinks);
      }
    }
  }

  var count = $hlinks.children().length;
  $btn.attr('count', count).toggleClass('hidden', !count);
  if (!count) {
    $btn.removeClass('close');
    $hlinks.addClass('hidden');
  }

  // update masthead height and the body/sidebar top padding
  var mastheadHeight = $('.masthead').height();
  $('body').css('padding-top', mastheadHeight + 'px');
  if ($(".author__urls-wrapper button").is(":visible")) {
    $(".sidebar").css("padding-top", "");
  } else {
    $(".sidebar").css("padding-top", mastheadHeight + "px");
  }

}

// Window listeners

$(window).on('resize', updateNav);
screen.orientation?.addEventListener?.('change', updateNav);
document.fonts?.ready.then(updateNav);

$btn.on('click', function () {
  $hlinks.toggleClass('hidden');
  $(this).toggleClass('close');
});

updateNav();
